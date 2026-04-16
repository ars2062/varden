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

/// Variable metadata safe to send to the UI: it never carries the value.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct VariableMeta {
    pub key: String,
    pub scope: String,
    pub kind: VariableKind,
    pub flags: Flags,
    /// Fingerprint of kind, flags and value; changes whenever any of them changes on the server.
    pub version: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Variable {
    pub meta: VariableMeta,
    pub value: Option<String>,
}

impl Variable {
    /// Builds a variable and computes `meta.version`.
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
                version: version(kind, flags, value.as_deref()),
            },
            value,
        }
    }
}

/// Fingerprints a variable's state for conflict detection.
///
/// A missing value (hidden variable) hashes differently from an empty one.
pub fn version(kind: VariableKind, flags: Flags, value: Option<&str>) -> String {
    let mut hasher = Sha256::new();
    hasher.update(format!("{kind:?}\0{flags:?}\0").as_bytes());
    match value {
        Some(value) => {
            hasher.update(b"v");
            hasher.update(value.as_bytes());
        }
        None => hasher.update(b"-"),
    }
    hex::encode(hasher.finalize())
}
