use crate::apply::apply;
use crate::backend::Backend;
use crate::backend::gitlab::{GitLab, ProjectRef};
use crate::connections::{Connection, ConnectionStore};
use crate::error::Error;
use crate::model::{Change, ChangeResult, VariableMeta};
use crate::secrets::SecretStore;

/// Everything commands need; held in Tauri managed state.
pub struct AppState {
    pub connections: ConnectionStore,
    pub secrets: Box<dyn SecretStore>,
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
    ) -> Result<Vec<ProjectRef>, Error> {
        self.gitlab(connection_id)?.search_projects(query).await
    }

    pub async fn list_variables(
        &self,
        connection_id: &str,
        project_id: u32,
    ) -> Result<Vec<VariableMeta>, Error> {
        let vars = self
            .gitlab(connection_id)?
            .list(&project_id.to_string())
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
            .get(&project_id.to_string(), key, scope)
            .await?;
        Ok(var.value)
    }

    pub async fn apply_changes(
        &self,
        connection_id: &str,
        project_id: u32,
        changes: &[Change],
    ) -> Result<Vec<ChangeResult>, Error> {
        let gitlab = self.gitlab(connection_id)?;
        Ok(apply(&gitlab, &project_id.to_string(), changes).await)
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
