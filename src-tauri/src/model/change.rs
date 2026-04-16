use serde::{Deserialize, Serialize};
use specta::Type;

use super::{Issue, Variable};
use crate::error::Error;

/// A drafted edit. `base_version` is the [`super::VariableMeta::version`] the edit was made against.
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
        base_version: String,
    },
    Delete {
        key: String,
        scope: String,
        base_version: String,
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
    /// The server state no longer matches the change's base; `None` when the variable is gone.
    Conflict {
        current_version: Option<String>,
    },
    Invalid {
        issues: Vec<Issue>,
    },
    Failed {
        error: Error,
    },
}
