use std::collections::HashMap;
use std::sync::Mutex;

use crate::error::Error;

const SERVICE: &str = "dev.varden";

/// Stores one secret per id: a token per connection id, plus app keys such as `snapshot-key`.
pub trait SecretStore: Send + Sync {
    fn set(&self, id: &str, secret: &str) -> Result<(), Error>;
    /// @throws NotFound when there is no entry for `id`; Keychain for any other failure
    fn get(&self, id: &str) -> Result<String, Error>;
    fn delete(&self, id: &str) -> Result<(), Error>;
}

/// The OS secret store: Keychain on macOS, Credential Manager on Windows, Secret Service on
/// Linux, and on Android SharedPreferences encrypted with an Android Keystore key.
pub struct Keyring;

#[cfg(not(target_os = "android"))]
fn entry(id: &str) -> Result<keyring::Entry, Error> {
    keyring::Entry::new(SERVICE, id).map_err(|e| Error::Keychain(e.to_string()))
}

/// Opens an entry in the Android store, installing it as the default store on first use.
#[cfg(target_os = "android")]
fn entry(id: &str) -> Result<keyring_core::Entry, Error> {
    static STORE: std::sync::OnceLock<Result<(), String>> = std::sync::OnceLock::new();
    STORE
        .get_or_init(|| {
            let store = android_native_keyring_store::Store::new().map_err(|e| e.to_string())?;
            keyring_core::set_default_store(store);
            Ok(())
        })
        .clone()
        .map_err(Error::Keychain)?;
    keyring_core::Entry::new(SERVICE, id).map_err(|e| Error::Keychain(e.to_string()))
}

impl SecretStore for Keyring {
    fn set(&self, id: &str, secret: &str) -> Result<(), Error> {
        entry(id)?
            .set_password(secret)
            .map_err(|e| Error::Keychain(e.to_string()))
    }

    fn get(&self, id: &str) -> Result<String, Error> {
        match entry(id)?.get_password() {
            Ok(secret) => Ok(secret),
            Err(keyring::Error::NoEntry) => Err(Error::NotFound(format!("no secret for {id}"))),
            Err(e) => Err(Error::Keychain(e.to_string())),
        }
    }

    fn delete(&self, id: &str) -> Result<(), Error> {
        match entry(id)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(Error::Keychain(e.to_string())),
        }
    }
}

/// Keeps secrets in memory after their first read, so the OS store (and its access prompt) is
/// hit at most once per secret per launch. Failed reads are not cached. Secrets live only in
/// this process's memory, never on disk.
pub struct SessionCache<S> {
    inner: S,
    cache: Mutex<HashMap<String, String>>,
}

impl<S: SecretStore> SessionCache<S> {
    pub fn new(inner: S) -> Self {
        Self {
            inner,
            cache: Mutex::default(),
        }
    }
}

impl<S: SecretStore> SecretStore for SessionCache<S> {
    fn set(&self, id: &str, secret: &str) -> Result<(), Error> {
        self.inner.set(id, secret)?;
        self.cache.lock().unwrap().insert(id.into(), secret.into());
        Ok(())
    }

    fn get(&self, id: &str) -> Result<String, Error> {
        if let Some(secret) = self.cache.lock().unwrap().get(id) {
            return Ok(secret.clone());
        }
        let secret = self.inner.get(id)?;
        self.cache.lock().unwrap().insert(id.into(), secret.clone());
        Ok(secret)
    }

    fn delete(&self, id: &str) -> Result<(), Error> {
        self.cache.lock().unwrap().remove(id);
        self.inner.delete(id)
    }
}

/// In-memory store for tests.
#[derive(Default)]
pub struct MemoryStore(Mutex<HashMap<String, String>>);

impl SecretStore for MemoryStore {
    fn set(&self, id: &str, secret: &str) -> Result<(), Error> {
        self.0.lock().unwrap().insert(id.into(), secret.into());
        Ok(())
    }

    fn get(&self, id: &str) -> Result<String, Error> {
        self.0
            .lock()
            .unwrap()
            .get(id)
            .cloned()
            .ok_or_else(|| Error::NotFound(format!("no secret for {id}")))
    }

    fn delete(&self, id: &str) -> Result<(), Error> {
        self.0.lock().unwrap().remove(id);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};

    use super::*;

    /// Counts reads and can be told to fail them.
    #[derive(Default)]
    struct Counting {
        inner: MemoryStore,
        reads: AtomicUsize,
        is_failing: std::sync::atomic::AtomicBool,
    }

    impl SecretStore for Counting {
        fn set(&self, id: &str, secret: &str) -> Result<(), Error> {
            self.inner.set(id, secret)
        }
        fn get(&self, id: &str) -> Result<String, Error> {
            self.reads.fetch_add(1, Ordering::SeqCst);
            if self.is_failing.load(Ordering::SeqCst) {
                return Err(Error::Keychain("denied".into()));
            }
            self.inner.get(id)
        }
        fn delete(&self, id: &str) -> Result<(), Error> {
            self.inner.delete(id)
        }
    }

    fn reads(store: &SessionCache<Counting>) -> usize {
        store.inner.reads.load(Ordering::SeqCst)
    }

    #[test]
    fn reads_each_secret_once_per_session() {
        let store = SessionCache::new(Counting::default());
        store.inner.inner.set("conn", "glpat-demo").unwrap();
        assert_eq!(store.get("conn").unwrap(), "glpat-demo");
        assert_eq!(store.get("conn").unwrap(), "glpat-demo");
        assert_eq!(reads(&store), 1);
    }

    #[test]
    fn set_and_delete_keep_the_cache_in_step() {
        let store = SessionCache::new(Counting::default());
        store.set("conn", "first").unwrap();
        assert_eq!(store.get("conn").unwrap(), "first");
        assert_eq!(reads(&store), 0);
        store.delete("conn").unwrap();
        assert!(matches!(store.get("conn"), Err(Error::NotFound(_))));
    }

    #[test]
    fn failed_reads_are_not_cached() {
        let store = SessionCache::new(Counting::default());
        store.inner.inner.set("conn", "glpat-demo").unwrap();
        store.inner.is_failing.store(true, Ordering::SeqCst);
        assert!(store.get("conn").is_err());
        store.inner.is_failing.store(false, Ordering::SeqCst);
        assert_eq!(store.get("conn").unwrap(), "glpat-demo");
    }
}
