use serde::Serialize;
use specta::Type;

/// Errors returned to the UI. Messages never contain tokens or variable values.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error, Serialize, Type)]
#[serde(tag = "code", content = "message")]
pub enum Error {
    #[error("unauthorized: {0}")]
    Unauthorized(String),
    #[error("forbidden: {0}")]
    Forbidden(String),
    #[error("not found: {0}")]
    NotFound(String),
    #[error("conflict: {0}")]
    Conflict(String),
    #[error("validation: {0}")]
    Validation(String),
    #[error("network: {0}")]
    Network(String),
    #[error("keychain: {0}")]
    Keychain(String),
    #[error("internal: {0}")]
    Internal(String),
}
