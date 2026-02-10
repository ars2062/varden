use serde::{Deserialize, Serialize};
use specta::Type;

use super::{Issue, Variable};
use crate::error::Error;

/// A drafted edit. `base_hash` is the value hash the edit was made against.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Change {
    Create {
        var: Variable,
    },
    Update {
        var: Variable,
        base_hash: Option<String>,
    },
    Delete {
        key: String,
        scope: String,
        base_hash: Option<String>,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ChangeResult {
    Applied,
    /// The server value no longer matches the change's base.
    Conflict {
        current_hash: Option<String>,
    },
    Invalid {
        issues: Vec<Issue>,
    },
    Failed {
        error: Error,
    },
}
