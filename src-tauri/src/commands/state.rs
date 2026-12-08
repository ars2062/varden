use crate::apply::{apply, capture};
use crate::backend::Backend;
use crate::backend::gitlab::GitLab;
use crate::connections::{Connection, ConnectionStore};
use crate::error::Error;
use crate::model::{
    Change, ChangeResult, Collection, CollectionKind, FailedSearch, SearchResults, Variable,
    VariableMeta,
};
use crate::secrets::SecretStore;
use crate::snapshots::{
    CollectionSnapshots, SnapshotStore, SnapshotSummary, snapshot_key, stored_snapshot_key,
};

/// Everything commands need; held in Tauri managed state.
pub struct AppState {
    pub transfers: crate::transfers::TransferStore,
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

    /// Searches groups and projects together. One kind failing still returns the other's
    /// results with the failure noted; both failing is an error.
    pub async fn search(&self, connection_id: &str, query: &str) -> Result<SearchResults, Error> {
        let gitlab = self.gitlab(connection_id)?;
        let (groups, projects) =
            tokio::join!(gitlab.search_groups(query), gitlab.search_projects(query));
        let mut results = SearchResults {
            items: Vec::new(),
            failed: Vec::new(),
        };
        for (kind, found) in [
            (CollectionKind::Group, groups),
            (CollectionKind::Project, projects),
        ] {
            match found {
                Ok(items) => results.items.extend(items),
                Err(error) => results.failed.push(FailedSearch { kind, error }),
            }
        }
        match results.failed.as_slice() {
            [first, _] => Err(first.error.clone()),
            _ => Ok(results),
        }
    }

    pub async fn list_variables(
        &self,
        connection_id: &str,
        collection: &Collection,
    ) -> Result<Vec<VariableMeta>, Error> {
        let vars = self.gitlab(connection_id)?.list(collection).await?;
        Ok(vars.into_iter().map(|v| v.meta).collect())
    }

    pub async fn reveal_variable(
        &self,
        connection_id: &str,
        collection: &Collection,
        key: &str,
        scope: &str,
    ) -> Result<Option<String>, Error> {
        let var = self
            .gitlab(connection_id)?
            .get(collection, key, scope)
            .await?;
        Ok(var.value)
    }

    /// Snapshots every target, then applies, then prunes old snapshots (never the new one, and
    /// only after restores have read theirs). Fails before any write when the snapshot can't be
    /// taken or saved. An empty batch takes no snapshot.
    pub async fn apply_changes(
        &self,
        connection_id: &str,
        collection: &Collection,
        changes: &[Change],
    ) -> Result<Vec<ChangeResult>, Error> {
        if changes.is_empty() {
            return Ok(Vec::new());
        }
        let changes = changes
            .iter()
            .map(|change| self.transfers.resolve(change))
            .collect::<Result<Vec<_>, _>>()?;
        let changes = changes.as_slice();
        let gitlab = self.gitlab(connection_id)?;
        let key = snapshot_key(self.secrets.as_ref())?;
        let entries = capture(&gitlab, collection, changes).await?;
        let snapshot = self
            .snapshots
            .save(&key, connection_id, collection, entries)?;
        let source = CollectionSnapshots {
            store: &self.snapshots,
            key,
            connection_id,
            collection: *collection,
        };
        let results = apply(&gitlab, collection, &source, changes).await;
        let _ = self
            .snapshots
            .prune(connection_id, collection, &snapshot.id);
        Ok(results)
    }

    /// The project's snapshots, newest first, without values.
    pub fn list_snapshots(
        &self,
        connection_id: &str,
        collection: &Collection,
    ) -> Result<Vec<SnapshotSummary>, Error> {
        match stored_snapshot_key(self.secrets.as_ref())? {
            Some(key) => self.snapshots.list(&key, connection_id, collection),
            None => Ok(Vec::new()),
        }
    }

    /// Fetches saved variables selected by exact key and scope; values remain in the core.
    pub async fn transfer_variables(
        &self,
        connection_id: &str,
        collection: &Collection,
        targets: &[VariableMeta],
    ) -> Result<Vec<Variable>, Error> {
        if targets.is_empty() {
            return Err(Error::Validation(
                "Select at least one saved variable.".into(),
            ));
        }
        let gitlab = self.gitlab(connection_id)?;
        let mut variables = Vec::with_capacity(targets.len());
        for target in targets {
            let var = gitlab.get(collection, &target.key, &target.scope).await?;
            if var.meta.version != target.version {
                return Err(Error::Conflict(
                    "Source variables changed. Refresh and copy again.".into(),
                ));
            }
            variables.push(var);
        }
        Ok(variables)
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
