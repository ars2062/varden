mod handlers;
mod state;

pub use state::AppState;
use tauri_specta::{Builder, collect_commands};

use crate::error::Error;

/// Path of the generated TypeScript bindings, relative to `src-tauri/`.
pub const BINDINGS_PATH: &str = "../src/api/generated/bindings.ts";

/// Registers every command and the types the UI needs.
pub fn builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .commands(collect_commands![
            handlers::list_connections,
            handlers::add_connection,
            handlers::remove_connection,
            handlers::search,
            handlers::list_variables,
            handlers::reveal_variable,
            handlers::validate_variable,
            handlers::apply_changes,
            handlers::list_snapshots,
            handlers::copy_variables,
            handlers::variable_clipboard,
            handlers::copy_variable_value,
            handlers::export_variables,
            handlers::import_variables,
            handlers::set_unsaved,
            handlers::quit,
        ])
        .typ::<Error>()
        .disable_serde_phases()
}

/// Writes the TypeScript bindings.
pub fn export_bindings() {
    builder()
        .export(specta_typescript::Typescript::default(), BINDINGS_PATH)
        .expect("failed to export typescript bindings");
}

#[cfg(test)]
mod tests {
    #[test]
    fn export_bindings() {
        super::export_bindings();
    }
}
