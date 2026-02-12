pub mod apply;
pub mod backend;
pub mod commands;
pub mod connections;
pub mod error;
pub mod model;
pub mod secrets;

use tauri::Manager;

use crate::commands::AppState;
use crate::connections::ConnectionStore;
use crate::secrets::Keyring;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = commands::builder();
    #[cfg(debug_assertions)]
    commands::export_bindings();

    tauri::Builder::default()
        .invoke_handler(builder.invoke_handler())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            app.manage(AppState {
                connections: ConnectionStore::new(dir),
                secrets: Box::new(Keyring),
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
