use crate::apply::{apply, capture};
use crate::backend::Backend;
use crate::backend::gitlab::GitLab;
use crate::connections::{Connection, ConnectionStore};
use crate::error::Error;
use crate::model::{Change, ChangeResult, Collection, CollectionRef, VariableMeta};
use crate::secrets::SecretStore;
use crate::snapshots::{
    CollectionSnapshots, SnapshotStore, SnapshotSummary, snapshot_key, stored_snapshot_key,
};

/// Everything commands need; held in Tauri managed state.
pub struct AppState {
    pub connections: ConnectionStore,
    pub secrets: Box<dyn SecretStore>,
    pub snapshots: SnapshotStore,
}

impl AppState {
    /// Verifies the token against the instance, then saves the connection and its token.
    pub async fn add_connection(
        &self,
        name: String,
        base_url: String,
        token: String,
        ca_pem: Option<String>,
    ) -> Result<Connection, Error> {
        let ca_pem = ca_pem.filter(|pem| !pem.trim().is_empty());
        GitLab::new(&base_url, token.clone(), ca_pem.as_deref())?
            .current_user()
            .await?;
        let connection = Connection {
            id: uuid::Uuid::new_v4().to_string(),
            name,
            base_url: base_url.trim_end_matches('/').to_owned(),
            ca_pem,
        };
        self.secrets.set(&connection.id, &token)?;
        if let Err(e) = self.connections.save(&connection) {
            let _ = self.secrets.delete(&connection.id);
            return Err(e);
        }
        Ok(connection)
    }

    pub fn remove_connection(&self, id: &str) -> Result<(), Error> {
        self.connections.remove(id)?;
        self.secrets.delete(id)
    }

    pub async fn search_projects(
        &self,
        connection_id: &str,
        query: &str,
    ) -> Result<Vec<CollectionRef>, Error> {
        self.gitlab(connection_id)?.search_projects(query).await
    }

    pub async fn list_variables(
        &self,
        connection_id: &str,
        project_id: u32,
    ) -> Result<Vec<VariableMeta>, Error> {
        let vars = self
            .gitlab(connection_id)?
            .list(&Collection::Project { id: project_id })
            .await?;
        Ok(vars.into_iter().map(|v| v.meta).collect())
    }

    pub async fn reveal_variable(
        &self,
        connection_id: &str,
        project_id: u32,
        key: &str,
        scope: &str,
    ) -> Result<Option<String>, Error> {
        let var = self
            .gitlab(connection_id)?
            .get(&Collection::Project { id: project_id }, key, scope)
            .await?;
        Ok(var.value)
    }

    /// Snapshots every target, then applies, then prunes old snapshots (never the new one, and
    /// only after restores have read theirs). Fails before any write when the snapshot can't be
    /// taken or saved. An empty batch takes no snapshot.
    pub async fn apply_changes(
        &self,
        connection_id: &str,
        project_id: u32,
        changes: &[Change],
    ) -> Result<Vec<ChangeResult>, Error> {
        if changes.is_empty() {
            return Ok(Vec::new());
        }
        let gitlab = self.gitlab(connection_id)?;
        let collection = Collection::Project { id: project_id };
        let key = snapshot_key(self.secrets.as_ref())?;
        let entries = capture(&gitlab, &collection, changes).await?;
        let snapshot = self
            .snapshots
            .save(&key, connection_id, &collection, entries)?;
        let source = CollectionSnapshots {
            store: &self.snapshots,
            key,
            connection_id,
            collection,
        };
        let results = apply(&gitlab, &collection, &source, changes).await;
        let _ = self
            .snapshots
            .prune(connection_id, &collection, &snapshot.id);
        Ok(results)
    }

    /// The project's snapshots, newest first, without values.
    pub fn list_snapshots(
        &self,
        connection_id: &str,
        project_id: u32,
    ) -> Result<Vec<SnapshotSummary>, Error> {
        match stored_snapshot_key(self.secrets.as_ref())? {
            Some(key) => {
                self.snapshots
                    .list(&key, connection_id, &Collection::Project { id: project_id })
            }
            None => Ok(Vec::new()),
        }
    }

    fn gitlab(&self, connection_id: &str) -> Result<GitLab, Error> {
        let connection = self.connections.get(connection_id)?;
        let token = self.secrets.get(connection_id).map_err(|e| match e {
            Error::NotFound(_) => Error::Keychain("no token saved for this connection".into()),
            e => e,
        })?;
        GitLab::new(&connection.base_url, token, connection.ca_pem.as_deref())
    }
}
