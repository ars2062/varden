use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use specta::Type;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
pub enum VariableKind {
    Env,
    File,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Flags {
    pub protected: bool,
    pub masked: bool,
    pub hidden: bool,
    pub raw: bool,
}

/// Variable metadata safe to send to the UI: the value is replaced by its hash.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct VariableMeta {
    pub key: String,
    pub scope: String,
    pub kind: VariableKind,
    pub flags: Flags,
    /// `None` when the backend does not return the value (hidden variables).
    pub value_hash: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Variable {
    pub meta: VariableMeta,
    pub value: Option<String>,
}

impl Variable {
    /// Builds a variable and fills `meta.value_hash` from `value`.
    pub fn new(
        key: &str,
        scope: &str,
        kind: VariableKind,
        flags: Flags,
        value: Option<String>,
    ) -> Self {
        Self {
            meta: VariableMeta {
                key: key.to_owned(),
                scope: scope.to_owned(),
                kind,
                flags,
                value_hash: value.as_deref().map(hash_value),
            },
            value,
        }
    }
}

/// Returns the lowercase hex SHA-256 of `value`.
pub fn hash_value(value: &str) -> String {
    hex::encode(Sha256::digest(value.as_bytes()))
}
