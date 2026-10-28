use tauri::{AppHandle, State};

use super::AppState;
use crate::connections::Connection;
use crate::error::Error;
use crate::exit_guard::ExitGuard;
use crate::model::{
    Change, ChangeResult, Collection, Issue, SearchResults, Variable, VariableMeta, validate,
};
use crate::snapshots::SnapshotSummary;

#[tauri::command]
#[specta::specta]
pub fn list_connections(state: State<'_, AppState>) -> Result<Vec<Connection>, Error> {
    state.connections.list()
}

#[tauri::command]
#[specta::specta]
pub async fn add_connection(
    state: State<'_, AppState>,
    name: String,
    base_url: String,
    token: String,
    ca_pem: Option<String>,
) -> Result<Connection, Error> {
    state.add_connection(name, base_url, token, ca_pem).await
}

#[tauri::command]
#[specta::specta]
pub fn remove_connection(state: State<'_, AppState>, id: String) -> Result<(), Error> {
    state.remove_connection(&id)
}

#[tauri::command]
#[specta::specta]
/// Searches the connection's groups and projects.
pub async fn search(
    state: State<'_, AppState>,
    connection_id: String,
    query: String,
) -> Result<SearchResults, Error> {
    state.search(&connection_id, &query).await
}

#[tauri::command]
#[specta::specta]
pub async fn list_variables(
    state: State<'_, AppState>,
    connection_id: String,
    collection: Collection,
) -> Result<Vec<VariableMeta>, Error> {
    state.list_variables(&connection_id, &collection).await
}

#[tauri::command]
#[specta::specta]
pub async fn reveal_variable(
    state: State<'_, AppState>,
    connection_id: String,
    collection: Collection,
    key: String,
    scope: String,
) -> Result<Option<String>, Error> {
    state
        .reveal_variable(&connection_id, &collection, &key, &scope)
        .await
}

#[tauri::command]
#[specta::specta]
pub fn validate_variable(variable: Variable) -> Vec<Issue> {
    validate(&variable)
}

#[tauri::command]
#[specta::specta]
pub async fn apply_changes(
    state: State<'_, AppState>,
    connection_id: String,
    collection: Collection,
    changes: Vec<Change>,
) -> Result<Vec<ChangeResult>, Error> {
    state
        .apply_changes(&connection_id, &collection, &changes)
        .await
}

/// Lists the project's snapshots, newest first. Never includes values.
#[tauri::command]
#[specta::specta]
pub fn list_snapshots(
    state: State<'_, AppState>,
    connection_id: String,
    collection: Collection,
) -> Result<Vec<SnapshotSummary>, Error> {
    state.list_snapshots(&connection_id, &collection)
}

/// Tells the core whether quitting now would discard drafts.
#[tauri::command]
#[specta::specta]
pub fn set_unsaved(guard: State<'_, ExitGuard>, unsaved: bool) {
    guard.set(unsaved);
}

/// Quits the app after the user confirmed discarding drafts.
#[tauri::command]
#[specta::specta]
pub fn quit(app: AppHandle) {
    app.exit(0);
}
