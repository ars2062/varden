pub mod gitlab;

use async_trait::async_trait;

use crate::error::Error;
use crate::model::{Collection, Variable};

/// A store of scoped variables, e.g. a GitLab project or (later) a k8s cluster.
///
/// `collection` identifies the container within the backend (a GitLab project or group).
#[async_trait]
pub trait Backend: Send + Sync {
    async fn list(&self, collection: &Collection) -> Result<Vec<Variable>, Error>;
    async fn get(&self, collection: &Collection, key: &str, scope: &str)
    -> Result<Variable, Error>;
    async fn create(&self, collection: &Collection, var: &Variable) -> Result<(), Error>;
    /// Updates flags and kind; the value is sent only when `var.value` is `Some`.
    async fn update(&self, collection: &Collection, var: &Variable) -> Result<(), Error>;
    async fn delete(&self, collection: &Collection, key: &str, scope: &str) -> Result<(), Error>;
}
