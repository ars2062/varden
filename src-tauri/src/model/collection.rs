use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::Error;

/// A container of variables: a GitLab project or group.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Collection {
    Project { id: u32 },
    Group { id: u32 },
}

/// A collection found by search, with its full path for display.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CollectionRef {
    pub collection: Collection,
    pub path: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum CollectionKind {
    Project,
    Group,
}

/// A search over one kind of collection that failed while the other succeeded.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct FailedSearch {
    pub kind: CollectionKind,
    pub error: Error,
}

/// Groups first, then projects; `failed` names a kind whose search failed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SearchResults {
    pub items: Vec<CollectionRef>,
    pub failed: Vec<FailedSearch>,
}
