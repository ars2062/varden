use std::fs;
use std::io;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::Error;

/// A saved GitLab instance. The token lives in the [`crate::secrets::SecretStore`], never here.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Connection {
    pub id: String,
    pub name: String,
    pub base_url: String,
    pub ca_pem: Option<String>,
}

/// Persists connections as JSON in the app data directory.
pub struct ConnectionStore {
    path: PathBuf,
}

impl ConnectionStore {
    /// @param dir directory holding `connections.json`; created on first save
    pub fn new(dir: PathBuf) -> Self {
        Self {
            path: dir.join("connections.json"),
        }
    }

    pub fn list(&self) -> Result<Vec<Connection>, Error> {
        match fs::read_to_string(&self.path) {
            Ok(text) => serde_json::from_str(&text).map_err(|e| Error::Internal(e.to_string())),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Vec::new()),
            Err(e) => Err(Error::Internal(e.to_string())),
        }
    }

    /// Inserts the connection, or replaces the one with the same id.
    pub fn save(&self, connection: &Connection) -> Result<(), Error> {
        let mut all = self.list()?;
        match all.iter_mut().find(|c| c.id == connection.id) {
            Some(existing) => *existing = connection.clone(),
            None => all.push(connection.clone()),
        }
        self.write(&all)
    }

    pub fn remove(&self, id: &str) -> Result<(), Error> {
        let mut all = self.list()?;
        all.retain(|c| c.id != id);
        self.write(&all)
    }

    pub fn get(&self, id: &str) -> Result<Connection, Error> {
        self.list()?
            .into_iter()
            .find(|c| c.id == id)
            .ok_or_else(|| Error::NotFound(format!("connection {id}")))
    }

    /// Writes to a temp file and renames it, so a crash never leaves a half-written file.
    fn write(&self, all: &[Connection]) -> Result<(), Error> {
        let io_err = |e: io::Error| Error::Internal(e.to_string());
        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir).map_err(io_err)?;
        }
        let tmp = self.path.with_extension("json.tmp");
        let text = serde_json::to_string_pretty(all).map_err(|e| Error::Internal(e.to_string()))?;
        fs::write(&tmp, text).map_err(io_err)?;
        fs::rename(&tmp, &self.path).map_err(io_err)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::secrets::{MemoryStore, SecretStore};

    fn demo(id: &str) -> Connection {
        Connection {
            id: id.into(),
            name: "Demo".into(),
            base_url: "https://gitlab.example.test".into(),
            ca_pem: None,
        }
    }

    #[test]
    fn list_is_empty_without_file() {
        let dir = tempfile::tempdir().unwrap();
        assert!(
            ConnectionStore::new(dir.path().into())
                .list()
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn save_then_list_roundtrips() {
        let dir = tempfile::tempdir().unwrap();
        let store = ConnectionStore::new(dir.path().join("nested"));
        store.save(&demo("a")).unwrap();
        store.save(&demo("b")).unwrap();
        assert_eq!(store.list().unwrap(), [demo("a"), demo("b")]);
        assert_eq!(store.get("b").unwrap(), demo("b"));
    }

    #[test]
    fn save_replaces_same_id() {
        let dir = tempfile::tempdir().unwrap();
        let store = ConnectionStore::new(dir.path().into());
        store.save(&demo("a")).unwrap();
        let renamed = Connection {
            name: "Renamed".into(),
            ..demo("a")
        };
        store.save(&renamed).unwrap();
        assert_eq!(store.list().unwrap(), [renamed]);
    }

    #[test]
    fn saved_file_contains_no_token() {
        let dir = tempfile::tempdir().unwrap();
        let store = ConnectionStore::new(dir.path().into());
        let secrets = MemoryStore::default();
        store.save(&demo("a")).unwrap();
        secrets.set("a", "glpat-demo-123").unwrap();
        let text = std::fs::read_to_string(dir.path().join("connections.json")).unwrap();
        assert!(!text.contains("glpat-demo-123"));
        assert_eq!(secrets.get("a").unwrap(), "glpat-demo-123");
    }

    #[test]
    fn remove_deletes_entry() {
        let dir = tempfile::tempdir().unwrap();
        let store = ConnectionStore::new(dir.path().into());
        store.save(&demo("a")).unwrap();
        store.remove("a").unwrap();
        assert!(store.list().unwrap().is_empty());
        assert!(matches!(store.get("a"), Err(Error::NotFound(_))));
    }
}
