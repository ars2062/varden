use std::sync::atomic::{AtomicBool, Ordering};

/// Whether the UI holds drafts that an app exit would discard; set by the `set_unsaved` command.
#[derive(Default)]
pub struct ExitGuard(AtomicBool);

impl ExitGuard {
    pub fn set(&self, unsaved: bool) {
        self.0.store(unsaved, Ordering::SeqCst);
    }

    /// Whether an exit request should wait for the UI to confirm.
    ///
    /// @param code `None` for user-initiated exits (Cmd+Q, last window closed), `Some` for `app.exit`
    pub fn should_hold(&self, code: Option<i32>) -> bool {
        code.is_none() && self.0.load(Ordering::SeqCst)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn holds_user_exit_only_while_unsaved() {
        let guard = ExitGuard::default();
        assert!(!guard.should_hold(None));
        guard.set(true);
        assert!(guard.should_hold(None));
        guard.set(false);
        assert!(!guard.should_hold(None));
    }

    #[test]
    fn never_holds_a_confirmed_exit() {
        let guard = ExitGuard::default();
        guard.set(true);
        assert!(!guard.should_hold(Some(0)));
    }
}
