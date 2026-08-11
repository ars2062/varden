use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::exit_guard::ExitGuard;

const QUIT_ID: &str = "varden-quit";

/// The macOS app menu with Varden's own Quit item.
///
/// The native Quit item terminates the process without raising `RunEvent::ExitRequested`,
/// so it can't be held for unsaved drafts; this item routes Cmd+Q through [`request_quit`].
pub fn build<R: Runtime, M: Manager<R>>(manager: &M) -> tauri::Result<Menu<R>> {
    let app = Submenu::with_items(
        manager,
        "Varden",
        true,
        &[
            &PredefinedMenuItem::about(manager, None, None)?,
            &PredefinedMenuItem::separator(manager)?,
            &PredefinedMenuItem::services(manager, None)?,
            &PredefinedMenuItem::separator(manager)?,
            &PredefinedMenuItem::hide(manager, None)?,
            &PredefinedMenuItem::hide_others(manager, None)?,
            &PredefinedMenuItem::show_all(manager, None)?,
            &PredefinedMenuItem::separator(manager)?,
            &MenuItem::with_id(manager, QUIT_ID, "Quit Varden", true, Some("CmdOrCtrl+Q"))?,
        ],
    )?;
    let edit = Submenu::with_items(
        manager,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(manager, None)?,
            &PredefinedMenuItem::redo(manager, None)?,
            &PredefinedMenuItem::separator(manager)?,
            &PredefinedMenuItem::cut(manager, None)?,
            &PredefinedMenuItem::copy(manager, None)?,
            &PredefinedMenuItem::paste(manager, None)?,
            &PredefinedMenuItem::select_all(manager, None)?,
        ],
    )?;
    let window = Submenu::with_items(
        manager,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(manager, None)?,
            &PredefinedMenuItem::fullscreen(manager, None)?,
            &PredefinedMenuItem::separator(manager)?,
            &PredefinedMenuItem::close_window(manager, None)?,
        ],
    )?;
    Menu::with_items(manager, &[&app, &edit, &window])
}

/// Handles menu clicks; only the Quit item needs code.
pub fn on_event<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    if event.id() == QUIT_ID {
        request_quit(app);
    }
}

/// Quits now, or asks the UI to confirm when drafts would be discarded.
pub fn request_quit<R: Runtime>(app: &AppHandle<R>) {
    if app.state::<ExitGuard>().should_hold(None) {
        let _ = app.emit("quit-requested", ());
    } else {
        app.exit(0);
    }
}
