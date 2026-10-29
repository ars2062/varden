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
