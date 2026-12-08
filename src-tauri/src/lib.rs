#[cfg(target_os = "android")]
mod android;
#[cfg(desktop)]
pub mod app_menu;
pub mod apply;
pub mod backend;
pub mod commands;
pub mod connections;
pub mod error;
pub mod exit_guard;
pub mod model;
pub mod secrets;
pub mod snapshots;
pub mod transfers;

use tauri::{Emitter, Manager, RunEvent};

use crate::commands::AppState;
use crate::connections::ConnectionStore;
use crate::exit_guard::ExitGuard;
use crate::secrets::{Keyring, SessionCache};
use crate::snapshots::SnapshotStore;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = commands::builder();
    #[cfg(all(debug_assertions, desktop))]
    commands::export_bindings();

    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(builder.invoke_handler())
        .manage(ExitGuard::default())
        .setup(|app| {
            #[cfg(target_os = "android")]
            android::init_tls()?;
            #[cfg(mobile)]
            app.handle().plugin(tauri_plugin_biometric::init())?;
            #[cfg(target_os = "macos")]
            {
                app.set_menu(app_menu::build(app)?)?;
                app.on_menu_event(app_menu::on_event);
            }
            let dir = app.path().app_data_dir()?;
            app.manage(AppState {
                transfers: Default::default(),
                snapshots: SnapshotStore::new(dir.join("snapshots")),
                connections: ConnectionStore::new(dir),
                secrets: Box::new(SessionCache::new(Keyring)),
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let RunEvent::ExitRequested { api, code, .. } = event
                && app.state::<ExitGuard>().should_hold(code)
            {
                api.prevent_exit();
                let _ = app.emit("quit-requested", ());
            }
        });
}
