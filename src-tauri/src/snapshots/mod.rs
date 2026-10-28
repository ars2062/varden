use std::fs;
use std::io;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::Error;
use crate::model::{Collection, Flags, VariableKind};
use crate::secrets::SecretStore;

/// Snapshots kept per project; older files are deleted after each save.
pub const RETENTION: usize = 50;

const EXTENSION: &str = "vsnap";
const NONCE_LEN: usize = 24;
const KEY_ID: &str = "snapshot-key";

/// The server state of every target an apply was about to write, taken just before it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub id: String,
    pub taken_at_ms: u64,
    pub entries: Vec<SnapshotEntry>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotEntry {
    pub key: String,
    pub scope: String,
    pub state: EntryState,
}

/// What `(key, scope)` looked like on the server. `Hidden` carries no value: GitLab never returns one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum EntryState {
    Present {
        kind: VariableKind,
        flags: Flags,
        value: String,
    },
    Absent,
    Hidden {
        kind: VariableKind,
        flags: Flags,
    },
}

/// The variant of an [`EntryState`], without its value.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum EntryStateTag {
    Present,
    Absent,
    Hidden,
}

/// A snapshot entry safe to send to the UI.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotEntryMeta {
    pub key: String,
    pub scope: String,
    pub state: EntryStateTag,
}

/// A snapshot without values, for listing.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotSummary {
    pub id: String,
    /// Exported as a plain `number` (the override only picks the TS type; JSON numbers carry
    /// unix millis exactly below 2^53).
    #[specta(type = u32)]
    pub taken_at_ms: u64,
    pub entries: Vec<SnapshotEntryMeta>,
}

impl From<&Snapshot> for SnapshotSummary {
    fn from(snapshot: &Snapshot) -> Self {
        Self {
            id: snapshot.id.clone(),
            taken_at_ms: snapshot.taken_at_ms,
            entries: snapshot
                .entries
                .iter()
                .map(|e| SnapshotEntryMeta {
                    key: e.key.clone(),
                    scope: e.scope.clone(),
                    state: match e.state {
                        EntryState::Present { .. } => EntryStateTag::Present,
                        EntryState::Absent => EntryStateTag::Absent,
                        EntryState::Hidden { .. } => EntryStateTag::Hidden,
                    },
                })
                .collect(),
        }
    }
}

/// Looks up what a snapshot recorded for one `(key, scope)`.
pub trait SnapshotSource: Send + Sync {
    /// @throws NotFound when the snapshot or the entry doesn't exist
    fn entry(&self, snapshot_id: &str, key: &str, scope: &str) -> Result<EntryState, Error>;
}

/// A collection's snapshots in a [`SnapshotStore`], opened with the snapshot key.
pub struct CollectionSnapshots<'a> {
    pub store: &'a SnapshotStore,
    pub key: [u8; 32],
    pub connection_id: &'a str,
    pub collection: Collection,
}

impl SnapshotSource for CollectionSnapshots<'_> {
    fn entry(&self, snapshot_id: &str, key: &str, scope: &str) -> Result<EntryState, Error> {
        self.store
            .load(&self.key, self.connection_id, &self.collection, snapshot_id)?
            .entries
            .into_iter()
            .find(|e| e.key == key && e.scope == scope)
            .map(|e| e.state)
            .ok_or_else(|| Error::NotFound(format!("{key} ({scope}) in snapshot {snapshot_id}")))
    }
}

/// Encrypted snapshot files under `<dir>/<connection id>/<segment>/<millis>-<random>.vsnap`, where
/// the segment is the project id or `group-<id>`.
///
/// Each file is a 24-byte nonce followed by the XChaCha20-Poly1305 ciphertext of the JSON
/// [`Snapshot`], authenticated together with its connection and segment.
pub struct SnapshotStore {
    dir: PathBuf,
}

impl SnapshotStore {
    /// @param dir root of the snapshot tree; created on first save
    pub fn new(dir: PathBuf) -> Self {
        Self { dir }
    }

    /// Seals and writes a new snapshot. Retention is applied separately by [`Self::prune`].
    pub fn save(
        &self,
        key: &[u8; 32],
        connection_id: &str,
        collection: &Collection,
        entries: Vec<SnapshotEntry>,
    ) -> Result<Snapshot, Error> {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(internal)?
            .as_millis() as u64;
        self.save_at(now, key, connection_id, collection, entries)
    }

    /// [`Self::save`] with an explicit timestamp.
    pub fn save_at(
        &self,
        taken_at_ms: u64,
        key: &[u8; 32],
        connection_id: &str,
        collection: &Collection,
        entries: Vec<SnapshotEntry>,
    ) -> Result<Snapshot, Error> {
        let dir = self.collection_dir(connection_id, collection)?;
        fs::create_dir_all(&dir).map_err(internal)?;
        let mut suffix = [0u8; 4];
        getrandom::fill(&mut suffix).map_err(internal)?;
        let snapshot = Snapshot {
            id: format!("{taken_at_ms}-{}", hex::encode(suffix)),
            taken_at_ms,
            entries,
        };
        let json = serde_json::to_vec(&snapshot).map_err(internal)?;
        let mut nonce = [0u8; NONCE_LEN];
        getrandom::fill(&mut nonce).map_err(internal)?;
        let sealed = cipher(key)
            .encrypt(
                &XNonce::from(nonce),
                Payload {
                    msg: &json,
                    aad: aad(connection_id, collection).as_bytes(),
                },
            )
            .map_err(|_| Error::Internal("snapshot encryption failed".into()))?;
        let path = dir.join(format!("{}.{EXTENSION}", snapshot.id));
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .map_err(internal)?;
        io::Write::write_all(&mut file, &[&nonce[..], &sealed].concat())
            .and_then(|()| file.sync_all())
            .map_err(|e| {
                let _ = fs::remove_file(&path);
                internal(e)
            })?;
        Ok(snapshot)
    }

    /// Deletes all but the newest [`RETENTION`] snapshots of the project, never `keep`.
    pub fn prune(
        &self,
        connection_id: &str,
        collection: &Collection,
        keep: &str,
    ) -> Result<(), Error> {
        let dir = self.collection_dir(connection_id, collection)?;
        let stale = self.files(&dir)?.into_iter().skip(RETENTION);
        for (_, path) in stale.filter(|(id, _)| id != keep) {
            let _ = fs::remove_file(path);
        }
        Ok(())
    }

    /// Summaries of the project's snapshots, newest first. Files that can't be read or
    /// decrypted are skipped.
    pub fn list(
        &self,
        key: &[u8; 32],
        connection_id: &str,
        collection: &Collection,
    ) -> Result<Vec<SnapshotSummary>, Error> {
        let dir = self.collection_dir(connection_id, collection)?;
        Ok(self
            .files(&dir)?
            .into_iter()
            .filter_map(|(id, _)| self.load(key, connection_id, collection, &id).ok())
            .map(|snapshot| SnapshotSummary::from(&snapshot))
            .collect())
    }

    /// Reads and decrypts one snapshot.
    ///
    /// @throws NotFound when no such snapshot exists; Internal when it can't be decrypted
    pub fn load(
        &self,
        key: &[u8; 32],
        connection_id: &str,
        collection: &Collection,
        id: &str,
    ) -> Result<Snapshot, Error> {
        if parse_id(id).is_none() {
            return Err(Error::Validation("invalid snapshot id".into()));
        }
        let path = self
            .collection_dir(connection_id, collection)?
            .join(format!("{id}.{EXTENSION}"));
        let bytes = match fs::read(&path) {
            Ok(bytes) => bytes,
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                return Err(Error::NotFound(format!("snapshot {id}")));
            }
            Err(e) => return Err(internal(e)),
        };
        if bytes.len() < NONCE_LEN {
            return Err(Error::Internal("snapshot file is truncated".into()));
        }
        let (nonce, sealed) = bytes.split_at(NONCE_LEN);
        let nonce: [u8; NONCE_LEN] = nonce.try_into().map_err(internal)?;
        let json = cipher(key)
            .decrypt(
                &XNonce::from(nonce),
                Payload {
                    msg: sealed,
                    aad: aad(connection_id, collection).as_bytes(),
                },
            )
            .map_err(|_| Error::Internal("snapshot can't be decrypted".into()))?;
        let snapshot: Snapshot = serde_json::from_slice(&json)
            .map_err(|_| Error::Internal("snapshot can't be parsed".into()))?;
        if snapshot.id != id {
            return Err(Error::Internal("snapshot id mismatch".into()));
        }
        Ok(snapshot)
    }

    fn collection_dir(
        &self,
        connection_id: &str,
        collection: &Collection,
    ) -> Result<PathBuf, Error> {
        let is_safe = !connection_id.is_empty()
            && connection_id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        if !is_safe {
            return Err(Error::Validation("invalid connection id".into()));
        }
        Ok(self.dir.join(connection_id).join(segment(collection)))
    }

    /// Snapshot ids and paths in `dir`, newest first.
    fn files(&self, dir: &PathBuf) -> Result<Vec<(String, PathBuf)>, Error> {
        let read = match fs::read_dir(dir) {
            Ok(read) => read,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(internal(e)),
        };
        let mut files: Vec<_> = read
            .filter_map(Result::ok)
            .map(|entry| entry.path())
            .filter(|path| path.extension().is_some_and(|ext| ext == EXTENSION))
            .filter_map(|path| {
                let id = path.file_stem()?.to_str()?.to_owned();
                Some((parse_id(&id)?, id, path))
            })
            .collect();
        files.sort_by(|a, b| b.0.cmp(&a.0));
        Ok(files.into_iter().map(|(_, id, path)| (id, path)).collect())
    }
}

/// Splits `<millis>-<8 hex>` into its parts; `None` for anything else.
fn parse_id(id: &str) -> Option<(u64, String)> {
    let (millis, suffix) = id.split_once('-')?;
    let is_suffix = suffix.len() == 8 && suffix.chars().all(|c| c.is_ascii_hexdigit());
    (is_suffix && millis.chars().all(|c| c.is_ascii_digit()))
        .then(|| Some((millis.parse().ok()?, suffix.to_owned())))
        .flatten()
}

/// The snapshot encryption key, stored hex-encoded under `snapshot-key`; generated only when
/// the store has no such entry, so an unreadable keychain never replaces an existing key.
/// First use is serialized so concurrent callers can't each store a different key.
///
/// @throws Keychain when the store can't be read or written
/// The snapshot key if one was stored, without creating it.
///
/// @throws Keychain when the store can't be read or the stored key is malformed
pub fn stored_snapshot_key(secrets: &dyn SecretStore) -> Result<Option<[u8; 32]>, Error> {
    match secrets.get(KEY_ID) {
        Ok(stored) => hex::decode(stored.trim())
            .ok()
            .and_then(|bytes| bytes.try_into().ok())
            .map(Some)
            .ok_or_else(|| Error::Keychain("stored snapshot key is malformed".into())),
        Err(Error::NotFound(_)) => Ok(None),
        Err(e) => Err(e),
    }
}

pub fn snapshot_key(secrets: &dyn SecretStore) -> Result<[u8; 32], Error> {
    static FIRST_USE: Mutex<()> = Mutex::new(());
    let _guard = FIRST_USE.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(key) = stored_snapshot_key(secrets)? {
        return Ok(key);
    }
    let mut key = [0u8; 32];
    getrandom::fill(&mut key).map_err(internal)?;
    secrets.set(KEY_ID, &hex::encode(key))?;
    Ok(key)
}

fn cipher(key: &[u8; 32]) -> XChaCha20Poly1305 {
    XChaCha20Poly1305::new(&(*key).into())
}

/// Names a collection on disk and in the AEAD data: `<project id>` (as in v0.3) or `group-<id>`.
fn segment(collection: &Collection) -> String {
    match collection {
        Collection::Project { id } => id.to_string(),
        Collection::Group { id } => format!("group-{id}"),
    }
}

fn aad(connection_id: &str, collection: &Collection) -> String {
    format!("varden-snapshot\0{connection_id}\0{}", segment(collection))
}

fn internal(e: impl std::fmt::Display) -> Error {
    Error::Internal(e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: [u8; 32] = [7; 32];
    const P7: Collection = Collection::Project { id: 7 };
    const G12: Collection = Collection::Group { id: 12 };
    const DEMO: &str = "https://api.example.test";

    fn entries() -> Vec<SnapshotEntry> {
        vec![
            SnapshotEntry {
                key: "API_URL".into(),
                scope: "*".into(),
                state: EntryState::Present {
                    kind: VariableKind::Env,
                    flags: Flags::default(),
                    value: DEMO.into(),
                },
            },
            SnapshotEntry {
                key: "NEW_FLAG".into(),
                scope: "main".into(),
                state: EntryState::Absent,
            },
        ]
    }

    fn store() -> (SnapshotStore, tempfile::TempDir) {
        let dir = tempfile::tempdir().unwrap();
        (SnapshotStore::new(dir.path().into()), dir)
    }

    fn files(dir: &tempfile::TempDir) -> Vec<PathBuf> {
        fs::read_dir(dir.path().join("demo").join("7"))
            .unwrap()
            .map(|e| e.unwrap().path())
            .collect()
    }

    #[test]
    fn roundtrips() {
        let (store, _dir) = store();
        let saved = store.save(&KEY, "demo", &P7, entries()).unwrap();
        assert_eq!(store.load(&KEY, "demo", &P7, &saved.id).unwrap(), saved);
        assert_eq!(saved.entries, entries());
    }

    #[test]
    fn file_does_not_contain_values() {
        let (store, dir) = store();
        store.save(&KEY, "demo", &P7, entries()).unwrap();
        let bytes = fs::read(&files(&dir)[0]).unwrap();
        let text = String::from_utf8_lossy(&bytes);
        assert!(!text.contains(DEMO));
        assert!(!text.contains("API_URL"));
    }

    #[test]
    fn wrong_key_fails_to_load() {
        let (store, _dir) = store();
        let saved = store.save(&KEY, "demo", &P7, entries()).unwrap();
        assert!(store.load(&[8; 32], "demo", &P7, &saved.id).is_err());
    }

    #[test]
    fn file_moved_to_another_project_fails_to_load() {
        let (store, dir) = store();
        let saved = store.save(&KEY, "demo", &P7, entries()).unwrap();
        let other = dir.path().join("demo").join("8");
        fs::create_dir_all(&other).unwrap();
        fs::rename(&files(&dir)[0], other.join(format!("{}.vsnap", saved.id))).unwrap();
        assert!(
            store
                .load(&KEY, "demo", &Collection::Project { id: 8 }, &saved.id)
                .is_err()
        );
    }

    #[test]
    fn list_skips_garbage_and_foreign_files() {
        let (store, dir) = store();
        let saved = store.save(&KEY, "demo", &P7, entries()).unwrap();
        let project = dir.path().join("demo").join("7");
        fs::write(project.join("1700000000000-deadbeef.vsnap"), b"garbage").unwrap();
        fs::write(project.join("1700000000001-deadbeef.vsnap"), b"").unwrap();
        fs::write(project.join("notes.txt"), b"hello").unwrap();
        fs::write(project.join("weird.vsnap"), b"hello").unwrap();
        let listed = store.list(&KEY, "demo", &P7).unwrap();
        assert_eq!(listed, [SnapshotSummary::from(&saved)]);
        assert_eq!(listed[0].entries[0].state, EntryStateTag::Present);
        assert!(!serde_json::to_string(&listed).unwrap().contains(DEMO));
    }

    #[test]
    fn list_of_unknown_project_is_empty() {
        let (store, _dir) = store();
        assert!(store.list(&KEY, "demo", &P7).unwrap().is_empty());
    }

    #[test]
    fn list_is_newest_first() {
        let (store, _dir) = store();
        let old = store.save_at(1_000, &KEY, "demo", &P7, entries()).unwrap();
        let new = store.save_at(20_000, &KEY, "demo", &P7, entries()).unwrap();
        let ids: Vec<_> = store
            .list(&KEY, "demo", &P7)
            .unwrap()
            .into_iter()
            .map(|s| s.id)
            .collect();
        assert_eq!(ids, [new.id, old.id]);
    }

    #[test]
    fn keeps_newest_fifty() {
        let (store, dir) = store();
        let saved: Vec<_> = (0..52)
            .map(|i| store.save_at(1_000 + i, &KEY, "demo", &P7, vec![]).unwrap())
            .collect();
        assert_eq!(files(&dir).len(), 52);
        store.prune("demo", &P7, &saved[51].id).unwrap();
        assert_eq!(files(&dir).len(), RETENTION);
        assert!(store.load(&KEY, "demo", &P7, &saved[0].id).is_err());
        assert!(store.load(&KEY, "demo", &P7, &saved[1].id).is_err());
        assert!(store.load(&KEY, "demo", &P7, &saved[2].id).is_ok());
    }

    #[test]
    fn prune_never_deletes_the_kept_snapshot() {
        let (store, _dir) = store();
        let kept = store.save_at(1, &KEY, "demo", &P7, vec![]).unwrap();
        for i in 0..RETENTION as u64 {
            store.save_at(1_000 + i, &KEY, "demo", &P7, vec![]).unwrap();
        }
        store.prune("demo", &P7, &kept.id).unwrap();
        assert!(store.load(&KEY, "demo", &P7, &kept.id).is_ok());
        assert_eq!(store.list(&KEY, "demo", &P7).unwrap().len(), RETENTION + 1);
    }

    #[test]
    fn parse_errors_do_not_echo_contents() {
        let (store, dir) = store();
        let id = "1700000000000-deadbeef";
        let json = format!(r#"{{"id":"{id}","takenAtMs":"{DEMO}","entries":[]}}"#);
        let nonce = [1u8; NONCE_LEN];
        let sealed = cipher(&KEY)
            .encrypt(
                &XNonce::from(nonce),
                Payload {
                    msg: json.as_bytes(),
                    aad: aad("demo", &P7).as_bytes(),
                },
            )
            .unwrap();
        let project = dir.path().join("demo").join("7");
        fs::create_dir_all(&project).unwrap();
        fs::write(
            project.join(format!("{id}.vsnap")),
            [&nonce[..], &sealed].concat(),
        )
        .unwrap();
        let err = store.load(&KEY, "demo", &P7, id).unwrap_err();
        assert!(!err.to_string().contains("example.test"), "{err}");
    }

    struct Slow(crate::secrets::MemoryStore);

    impl SecretStore for Slow {
        fn set(&self, id: &str, secret: &str) -> Result<(), Error> {
            self.0.set(id, secret)
        }
        fn get(&self, id: &str) -> Result<String, Error> {
            let got = self.0.get(id);
            std::thread::sleep(std::time::Duration::from_millis(30));
            got
        }
        fn delete(&self, id: &str) -> Result<(), Error> {
            self.0.delete(id)
        }
    }

    #[test]
    fn concurrent_first_use_agrees_on_one_key() {
        let secrets = Slow(crate::secrets::MemoryStore::default());
        let (a, b) = std::thread::scope(|scope| {
            let a = scope.spawn(|| snapshot_key(&secrets).unwrap());
            let b = scope.spawn(|| snapshot_key(&secrets).unwrap());
            (a.join().unwrap(), b.join().unwrap())
        });
        assert_eq!(a, b);
    }

    #[test]
    fn stored_key_is_none_before_first_use() {
        let secrets = crate::secrets::MemoryStore::default();
        assert_eq!(stored_snapshot_key(&secrets).unwrap(), None);
        let key = snapshot_key(&secrets).unwrap();
        assert_eq!(stored_snapshot_key(&secrets).unwrap(), Some(key));
    }

    #[test]
    fn same_millisecond_saves_keep_both() {
        let (store, dir) = store();
        let a = store.save_at(5, &KEY, "demo", &P7, entries()).unwrap();
        let b = store.save_at(5, &KEY, "demo", &P7, vec![]).unwrap();
        assert_ne!(a.id, b.id);
        assert_eq!(files(&dir).len(), 2);
    }

    #[test]
    fn snapshot_key_is_generated_once() {
        let secrets = crate::secrets::MemoryStore::default();
        let first = snapshot_key(&secrets).unwrap();
        assert_eq!(snapshot_key(&secrets).unwrap(), first);
        let stored = secrets.get("snapshot-key").unwrap();
        assert_eq!(stored.len(), 64);
        assert!(stored.chars().all(|c| c.is_ascii_hexdigit()));
    }

    struct Locked;

    impl SecretStore for Locked {
        fn set(&self, _: &str, _: &str) -> Result<(), Error> {
            panic!("must not overwrite the key")
        }
        fn get(&self, _: &str) -> Result<String, Error> {
            Err(Error::Keychain("locked".into()))
        }
        fn delete(&self, _: &str) -> Result<(), Error> {
            Ok(())
        }
    }

    #[test]
    fn unreadable_keychain_keeps_the_key() {
        assert!(matches!(snapshot_key(&Locked), Err(Error::Keychain(_))));
    }

    #[test]
    fn malformed_snapshot_key_is_an_error() {
        let secrets = crate::secrets::MemoryStore::default();
        secrets.set("snapshot-key", "nope").unwrap();
        assert!(matches!(snapshot_key(&secrets), Err(Error::Keychain(_))));
    }

    #[test]
    fn rejects_path_like_ids() {
        let (store, _dir) = store();
        assert!(matches!(
            store.list(&KEY, "../etc", &P7),
            Err(Error::Validation(_))
        ));
        assert!(matches!(
            store.load(&KEY, "demo", &P7, "../../x"),
            Err(Error::Validation(_))
        ));
    }

    fn seal(dir: &tempfile::TempDir, segment: &str, aad: &str, id: &str) {
        let json = format!(r#"{{"id":"{id}","takenAtMs":1,"entries":[]}}"#);
        let nonce = [2u8; NONCE_LEN];
        let sealed = cipher(&KEY)
            .encrypt(
                &XNonce::from(nonce),
                Payload {
                    msg: json.as_bytes(),
                    aad: aad.as_bytes(),
                },
            )
            .unwrap();
        let project = dir.path().join("demo").join(segment);
        fs::create_dir_all(&project).unwrap();
        fs::write(
            project.join(format!("{id}.vsnap")),
            [&nonce[..], &sealed].concat(),
        )
        .unwrap();
    }

    #[test]
    fn v03_project_file_still_loads() {
        let (store, dir) = store();
        let id = "1700000000000-0badc0de";
        seal(&dir, "7", "varden-snapshot\0demo\x007", id);
        assert!(store.load(&KEY, "demo", &P7, id).is_ok());
    }

    #[test]
    fn group_snapshots_live_in_group_dir() {
        let (store, dir) = store();
        let saved = store.save(&KEY, "demo", &G12, entries()).unwrap();
        let path = dir
            .path()
            .join("demo")
            .join("group-12")
            .join(format!("{}.vsnap", saved.id));
        assert!(path.exists());
        assert_eq!(store.load(&KEY, "demo", &G12, &saved.id).unwrap(), saved);
    }

    #[test]
    fn same_id_project_and_group_snapshots_are_separate() {
        let (store, _dir) = store();
        let project = Collection::Project { id: 12 };
        let a = store.save_at(1, &KEY, "demo", &project, vec![]).unwrap();
        let b = store.save_at(2, &KEY, "demo", &G12, vec![]).unwrap();
        let ids = |c: &Collection| -> Vec<String> {
            store
                .list(&KEY, "demo", c)
                .unwrap()
                .into_iter()
                .map(|s| s.id)
                .collect()
        };
        assert_eq!(ids(&project), [a.id]);
        assert_eq!(ids(&G12), [b.id]);
    }

    #[test]
    fn group_snapshot_does_not_open_as_project() {
        let (store, dir) = store();
        let saved = store.save(&KEY, "demo", &G12, vec![]).unwrap();
        let name = format!("{}.vsnap", saved.id);
        let project = dir.path().join("demo").join("12");
        fs::create_dir_all(&project).unwrap();
        fs::copy(
            dir.path().join("demo").join("group-12").join(&name),
            project.join(&name),
        )
        .unwrap();
        assert!(
            store
                .load(&KEY, "demo", &Collection::Project { id: 12 }, &saved.id)
                .is_err()
        );
    }
}
