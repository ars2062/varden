use serde::{Deserialize, Serialize};
use specta::Type;

use super::{Issue, Variable, VariableMeta};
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
    /// Copies `key` from one scope to another; the core reads the source value at apply time.
    /// `base_version` is `None` when the target must not exist yet.
    Copy {
        key: String,
        from_scope: String,
        to_scope: String,
        base_version: Option<String>,
    },
    /// Stages an immutable in-memory copy or import without exposing its value.
    Transfer {
        transfer_id: String,
        meta: VariableMeta,
        base_version: Option<String>,
    },
    /// Puts `(key, scope)` back to what snapshot `snapshot_id` recorded; the core reads the
    /// recorded value at apply time. `base_version` is `None` when the variable is absent now.
    Restore {
        snapshot_id: String,
        key: String,
        scope: String,
        base_version: Option<String>,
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
