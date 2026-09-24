use crate::backend::Backend;
use crate::error::Error;
use crate::model::{Change, ChangeResult, Issue, Level, Variable, validate};
use crate::snapshots::{EntryState, SnapshotEntry, SnapshotSource};

/// Applies changes one by one, in order.
///
/// Each change is validated, then checked against the server's current value; a change whose
/// base no longer matches is reported as a conflict and not written. A failure does not stop
/// the remaining changes. Nothing is retried. Restores read their values from `snapshots`.
pub async fn apply(
    backend: &dyn Backend,
    collection: &str,
    snapshots: &dyn SnapshotSource,
    changes: &[Change],
) -> Vec<ChangeResult> {
    let mut results = Vec::with_capacity(changes.len());
    for change in changes {
        results.push(apply_one(backend, collection, snapshots, change).await);
    }
    results
}

/// Reads the current server state of every `(key, scope)` the changes will write, once each,
/// in first-seen order.
///
/// @throws any backend error other than `NotFound`; nothing is written either way
pub async fn capture(
    backend: &dyn Backend,
    collection: &str,
    changes: &[Change],
) -> Result<Vec<SnapshotEntry>, Error> {
    let mut entries: Vec<SnapshotEntry> = Vec::new();
    for change in changes {
        let (key, scope) = target(change);
        if entries.iter().any(|e| e.key == key && e.scope == scope) {
            continue;
        }
        let state = match backend.get(collection, key, scope).await {
            Ok(Variable {
                meta,
                value: Some(value),
            }) => EntryState::Present {
                kind: meta.kind,
                flags: meta.flags,
                value,
            },
            Ok(Variable { meta, value: None }) => EntryState::Hidden {
                kind: meta.kind,
                flags: meta.flags,
            },
            Err(Error::NotFound(_)) => EntryState::Absent,
            Err(e) => return Err(e),
        };
        entries.push(SnapshotEntry {
            key: key.to_owned(),
            scope: scope.to_owned(),
            state,
        });
    }
    Ok(entries)
}

/// The `(key, scope)` a change writes.
fn target(change: &Change) -> (&str, &str) {
    match change {
        Change::Create { var } | Change::Update { var, .. } => (&var.meta.key, &var.meta.scope),
        Change::Delete { key, scope, .. } => (key, scope),
        Change::Copy { key, to_scope, .. } => (key, to_scope),
        Change::Restore { key, scope, .. } => (key, scope),
    }
}

async fn apply_one(
    backend: &dyn Backend,
    collection: &str,
    snapshots: &dyn SnapshotSource,
    change: &Change,
) -> ChangeResult {
    match change {
        Change::Restore {
            snapshot_id,
            key,
            scope,
            base_version,
        } => match resolve_restore(
            backend,
            collection,
            snapshots,
            snapshot_id,
            key,
            scope,
            base_version,
        )
        .await
        {
            Ok(resolved) => apply_checked(backend, collection, &resolved).await,
            Err(result) => result,
        },
        Change::Copy {
            key,
            from_scope,
            to_scope,
            base_version,
        } => match resolve_copy(backend, collection, key, from_scope, to_scope, base_version).await
        {
            Ok(resolved) => apply_checked(backend, collection, &resolved).await,
            Err(result) => result,
        },
        _ => apply_checked(backend, collection, change).await,
    }
}

/// Turns a copy into the create or update it amounts to, reading the source value.
async fn resolve_copy(
    backend: &dyn Backend,
    collection: &str,
    key: &str,
    from_scope: &str,
    to_scope: &str,
    base_version: &Option<String>,
) -> Result<Change, ChangeResult> {
    let source = backend
        .get(collection, key, from_scope)
        .await
        .map_err(|error| ChangeResult::Failed { error })?;
    if source.value.is_none() {
        return Err(ChangeResult::Invalid {
            issues: vec![Issue {
                level: Level::Error,
                field: "value",
                message: "Hidden values can't be copied. Re-enter it in the target scope.".into(),
            }],
        });
    }
    let var = Variable::new(
        key,
        to_scope,
        source.meta.kind,
        source.meta.flags,
        source.value,
    );
    Ok(match base_version {
        None => Change::Create { var },
        Some(base_version) => Change::Update {
            var,
            base_version: base_version.clone(),
        },
    })
}

/// Turns a restore into the create, update or delete that puts the recorded state back.
///
/// Restoring an absent entry with no base is a no-op when the variable is still absent, and a
/// conflict when it has been created since.
async fn resolve_restore(
    backend: &dyn Backend,
    collection: &str,
    snapshots: &dyn SnapshotSource,
    snapshot_id: &str,
    key: &str,
    scope: &str,
    base_version: &Option<String>,
) -> Result<Change, ChangeResult> {
    let state = snapshots
        .entry(snapshot_id, key, scope)
        .map_err(|error| ChangeResult::Failed { error })?;
    match (state, base_version) {
        (EntryState::Present { kind, flags, value }, None) => Ok(Change::Create {
            var: Variable::new(key, scope, kind, flags, Some(value)),
        }),
        (EntryState::Present { kind, flags, value }, Some(base_version)) => Ok(Change::Update {
            var: Variable::new(key, scope, kind, flags, Some(value)),
            base_version: base_version.clone(),
        }),
        (EntryState::Absent, Some(base_version)) => Ok(Change::Delete {
            key: key.to_owned(),
            scope: scope.to_owned(),
            base_version: base_version.clone(),
        }),
        (EntryState::Absent, None) => Err(match backend.get(collection, key, scope).await {
            Err(Error::NotFound(_)) => ChangeResult::Applied,
            Err(error) => ChangeResult::Failed { error },
            Ok(current) => ChangeResult::Conflict {
                current_version: Some(current.meta.version),
            },
        }),
        (EntryState::Hidden { .. }, _) => Err(ChangeResult::Invalid {
            issues: vec![Issue {
                level: Level::Error,
                field: "value",
                message: "Hidden values weren't captured, so this can't be restored.".into(),
            }],
        }),
    }
}

async fn apply_checked(backend: &dyn Backend, collection: &str, change: &Change) -> ChangeResult {
    if let Change::Create { var } | Change::Update { var, .. } = change {
        let issues = validate(var);
        if issues.iter().any(|i| i.level == Level::Error) {
            return ChangeResult::Invalid { issues };
        }
    }
    let (key, scope) = target(change);
    let current = match backend.get(collection, key, scope).await {
        Ok(var) => Some(var.meta.version),
        Err(Error::NotFound(_)) => None,
        Err(error) => return ChangeResult::Failed { error },
    };
    let written = match (change, current) {
        (Change::Create { var }, None) => backend.create(collection, var).await,
        (Change::Create { .. }, Some(current)) => {
            return ChangeResult::Conflict {
                current_version: Some(current),
            };
        }
        (Change::Update { .. }, None) => {
            return ChangeResult::Conflict {
                current_version: None,
            };
        }
        (Change::Delete { .. }, None) => return ChangeResult::Applied,
        (
            Change::Update { base_version, .. } | Change::Delete { base_version, .. },
            Some(current),
        ) if current != *base_version => {
            return ChangeResult::Conflict {
                current_version: Some(current),
            };
        }
        (Change::Update { var, .. }, Some(_)) => backend.update(collection, var).await,
        (Change::Delete { key, scope, .. }, Some(_)) => {
            backend.delete(collection, key, scope).await
        }
        (Change::Copy { .. } | Change::Restore { .. }, _) => {
            unreachable!("copies and restores are resolved by apply_one")
        }
    };
    match written {
        Ok(()) => ChangeResult::Applied,
        Err(error) => ChangeResult::Failed { error },
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use async_trait::async_trait;

    use super::*;
    use crate::model::{Flags, Variable, VariableKind};

    /// Snapshot entries recorded under the id `s1`.
    #[derive(Default)]
    struct Recorded(Vec<SnapshotEntry>);

    impl SnapshotSource for Recorded {
        fn entry(&self, snapshot_id: &str, key: &str, scope: &str) -> Result<EntryState, Error> {
            if snapshot_id != "s1" {
                return Err(Error::NotFound("snapshot".into()));
            }
            self.0
                .iter()
                .find(|e| e.key == key && e.scope == scope)
                .map(|e| e.state.clone())
                .ok_or_else(|| Error::NotFound("entry".into()))
        }
    }

    fn recorded(key: &str, state: EntryState) -> Recorded {
        Recorded(vec![SnapshotEntry {
            key: key.into(),
            scope: "develop".into(),
            state,
        }])
    }

    fn present(value: &str) -> EntryState {
        EntryState::Present {
            kind: VariableKind::File,
            flags: Flags {
                protected: true,
                ..Flags::default()
            },
            value: value.into(),
        }
    }

    fn restore(key: &str, base_version: Option<String>) -> Change {
        Change::Restore {
            snapshot_id: "s1".into(),
            key: key.into(),
            scope: "develop".into(),
            base_version,
        }
    }

    #[derive(Default)]
    struct Memory {
        vars: Mutex<Vec<Variable>>,
        writes: Mutex<usize>,
        fail_write: Option<usize>,
        fail_get: bool,
    }

    impl Memory {
        fn with(vars: Vec<Variable>) -> Self {
            Self {
                vars: Mutex::new(vars),
                ..Self::default()
            }
        }

        fn value(&self, key: &str, scope: &str) -> Option<Option<String>> {
            self.vars
                .lock()
                .unwrap()
                .iter()
                .find(|v| v.meta.key == key && v.meta.scope == scope)
                .map(|v| v.value.clone())
        }

        fn write(&self) -> Result<(), Error> {
            let mut writes = self.writes.lock().unwrap();
            *writes += 1;
            if self.fail_write == Some(*writes) {
                return Err(Error::Network("boom".into()));
            }
            Ok(())
        }
    }

    #[async_trait]
    impl Backend for Memory {
        async fn list(&self, _: &str) -> Result<Vec<Variable>, Error> {
            Ok(self.vars.lock().unwrap().clone())
        }
        async fn get(&self, _: &str, key: &str, scope: &str) -> Result<Variable, Error> {
            if self.fail_get {
                return Err(Error::Network("down".into()));
            }
            self.vars
                .lock()
                .unwrap()
                .iter()
                .find(|v| v.meta.key == key && v.meta.scope == scope)
                .cloned()
                .ok_or_else(|| Error::NotFound("404".into()))
        }
        async fn create(&self, _: &str, var: &Variable) -> Result<(), Error> {
            self.write()?;
            self.vars.lock().unwrap().push(var.clone());
            Ok(())
        }
        async fn update(&self, _: &str, var: &Variable) -> Result<(), Error> {
            self.write()?;
            let mut vars = self.vars.lock().unwrap();
            let existing = vars
                .iter_mut()
                .find(|v| v.meta.key == var.meta.key && v.meta.scope == var.meta.scope)
                .unwrap();
            let value = var.value.clone().or(existing.value.clone());
            *existing = Variable::new(
                &var.meta.key,
                &var.meta.scope,
                var.meta.kind,
                var.meta.flags,
                value,
            );
            Ok(())
        }
        async fn delete(&self, _: &str, key: &str, scope: &str) -> Result<(), Error> {
            self.write()?;
            self.vars
                .lock()
                .unwrap()
                .retain(|v| !(v.meta.key == key && v.meta.scope == scope));
            Ok(())
        }
    }

    fn var(key: &str, value: Option<&str>) -> Variable {
        Variable::new(
            key,
            "develop",
            VariableKind::Env,
            Flags::default(),
            value.map(Into::into),
        )
    }

    fn base(key: &str, value: &str) -> String {
        var(key, Some(value)).meta.version
    }

    fn update(key: &str, value: &str, base_value: &str) -> Change {
        Change::Update {
            var: var(key, Some(value)),
            base_version: base(key, base_value),
        }
    }

    #[tokio::test]
    async fn applies_when_base_matches() {
        let backend = Memory::with(vec![var("A", Some("a"))]);
        let results = apply(
            &backend,
            "1",
            &Recorded::default(),
            &[update("A", "b", "a")],
        )
        .await;
        assert_eq!(results, [ChangeResult::Applied]);
        assert_eq!(backend.value("A", "develop"), Some(Some("b".into())));
    }

    #[tokio::test]
    async fn conflict_when_server_changed() {
        let backend = Memory::with(vec![var("A", Some("b"))]);
        let results = apply(
            &backend,
            "1",
            &Recorded::default(),
            &[update("A", "c", "a")],
        )
        .await;
        assert_eq!(
            results,
            [ChangeResult::Conflict {
                current_version: Some(base("A", "b"))
            }]
        );
        assert_eq!(backend.value("A", "develop"), Some(Some("b".into())));
    }

    #[tokio::test]
    async fn create_conflicts_if_exists() {
        let backend = Memory::with(vec![var("A", Some("a"))]);
        let results = apply(
            &backend,
            "1",
            &Recorded::default(),
            &[Change::Create {
                var: var("A", Some("x")),
            }],
        )
        .await;
        assert!(matches!(results[0], ChangeResult::Conflict { .. }));
        assert_eq!(backend.value("A", "develop"), Some(Some("a".into())));
    }

    #[tokio::test]
    async fn create_writes_when_absent() {
        let backend = Memory::default();
        let results = apply(
            &backend,
            "1",
            &Recorded::default(),
            &[Change::Create {
                var: var("A", Some("x")),
            }],
        )
        .await;
        assert_eq!(results, [ChangeResult::Applied]);
        assert_eq!(backend.value("A", "develop"), Some(Some("x".into())));
    }

    #[tokio::test]
    async fn delete_checks_base() {
        let backend = Memory::with(vec![var("A", Some("b"))]);
        let stale = Change::Delete {
            key: "A".into(),
            scope: "develop".into(),
            base_version: base("A", "a"),
        };
        assert!(matches!(
            apply(&backend, "1", &Recorded::default(), &[stale]).await[0],
            ChangeResult::Conflict { .. }
        ));
        let fresh = Change::Delete {
            key: "A".into(),
            scope: "develop".into(),
            base_version: base("A", "b"),
        };
        assert_eq!(
            apply(&backend, "1", &Recorded::default(), &[fresh]).await,
            [ChangeResult::Applied]
        );
        assert_eq!(backend.value("A", "develop"), None);
    }

    #[tokio::test]
    async fn invalid_change_not_sent() {
        let backend = Memory::with(vec![var("A", Some("a"))]);
        let mut masked = var("A", Some("short"));
        masked.meta.flags.masked = true;
        let change = Change::Update {
            var: masked,
            base_version: base("A", "a"),
        };
        let results = apply(&backend, "1", &Recorded::default(), &[change]).await;
        assert!(matches!(results[0], ChangeResult::Invalid { .. }));
        assert_eq!(*backend.writes.lock().unwrap(), 0);
    }

    #[tokio::test]
    async fn warnings_do_not_block() {
        let backend = Memory::with(vec![var("A", Some("a"))]);
        let results = apply(
            &backend,
            "1",
            &Recorded::default(),
            &[update("A", "pa$word", "a")],
        )
        .await;
        assert_eq!(results, [ChangeResult::Applied]);
    }

    #[tokio::test]
    async fn continues_after_failure() {
        let backend = Memory {
            fail_write: Some(2),
            ..Memory::with(vec![
                var("A", Some("a")),
                var("B", Some("a")),
                var("C", Some("a")),
            ])
        };
        let changes = [
            update("A", "x", "a"),
            update("B", "x", "a"),
            update("C", "x", "a"),
        ];
        let results = apply(&backend, "1", &Recorded::default(), &changes).await;
        assert_eq!(results[0], ChangeResult::Applied);
        assert!(matches!(results[1], ChangeResult::Failed { .. }));
        assert_eq!(results[2], ChangeResult::Applied);
    }

    #[tokio::test]
    async fn hidden_update_skips_value_check() {
        let mut hidden = var("S", None);
        hidden.meta.flags.hidden = true;
        let backend = Memory::with(vec![hidden.clone()]);
        let base_version = hidden.meta.version.clone();
        hidden.meta.flags.protected = true;
        let change = Change::Update {
            var: hidden,
            base_version,
        };
        assert_eq!(
            apply(&backend, "1", &Recorded::default(), &[change]).await,
            [ChangeResult::Applied]
        );
        assert_eq!(backend.value("S", "develop"), Some(None));
    }

    #[tokio::test]
    async fn conflict_when_flags_changed_on_server() {
        let flags = Flags {
            protected: true,
            ..Flags::default()
        };
        let protected = Variable::new("A", "develop", VariableKind::Env, flags, Some("a".into()));
        let backend = Memory::with(vec![protected]);
        let loaded = var("A", Some("a"));
        let change = Change::Update {
            var: var("A", Some("b")),
            base_version: loaded.meta.version.clone(),
        };
        let results = apply(&backend, "1", &Recorded::default(), &[change]).await;
        assert!(
            matches!(results[0], ChangeResult::Conflict { .. }),
            "{results:?}"
        );
        assert_eq!(backend.value("A", "develop"), Some(Some("a".into())));
    }

    #[tokio::test]
    async fn conflict_when_hidden_flags_changed_on_server() {
        let hidden = Flags {
            hidden: true,
            ..Flags::default()
        };
        let loaded = Variable::new("S", "develop", VariableKind::Env, hidden, None);
        let on_server = Variable::new(
            "S",
            "develop",
            VariableKind::Env,
            Flags {
                protected: true,
                ..hidden
            },
            None,
        );
        let backend = Memory::with(vec![on_server]);
        let change = Change::Update {
            var: loaded.clone(),
            base_version: loaded.meta.version.clone(),
        };
        assert!(matches!(
            apply(&backend, "1", &Recorded::default(), &[change]).await[0],
            ChangeResult::Conflict { .. }
        ));
    }

    fn copy(key: &str, base_version: Option<String>) -> Change {
        Change::Copy {
            key: key.into(),
            from_scope: "develop".into(),
            to_scope: "main".into(),
            base_version,
        }
    }

    fn in_main(key: &str, value: &str) -> Variable {
        Variable::new(
            key,
            "main",
            VariableKind::Env,
            Flags::default(),
            Some(value.into()),
        )
    }

    #[tokio::test]
    async fn copy_creates_absent_target_from_source() {
        let source = Variable::new(
            "A",
            "develop",
            VariableKind::File,
            Flags {
                protected: true,
                ..Flags::default()
            },
            Some("x".into()),
        );
        let backend = Memory::with(vec![source]);
        assert_eq!(
            apply(&backend, "1", &Recorded::default(), &[copy("A", None)]).await,
            [ChangeResult::Applied]
        );
        let copied = backend.get("1", "A", "main").await.unwrap();
        assert_eq!(copied.value.as_deref(), Some("x"));
        assert_eq!(copied.meta.kind, VariableKind::File);
        assert!(copied.meta.flags.protected);
    }

    #[tokio::test]
    async fn copy_without_base_conflicts_when_target_exists() {
        let backend = Memory::with(vec![var("A", Some("x")), in_main("A", "old")]);
        assert!(matches!(
            apply(&backend, "1", &Recorded::default(), &[copy("A", None)]).await[0],
            ChangeResult::Conflict { .. }
        ));
        assert_eq!(backend.value("A", "main"), Some(Some("old".into())));
    }

    #[tokio::test]
    async fn copy_overwrites_target_at_base() {
        let target = in_main("A", "old");
        let base = target.meta.version.clone();
        let backend = Memory::with(vec![var("A", Some("x")), target]);
        assert_eq!(
            apply(
                &backend,
                "1",
                &Recorded::default(),
                &[copy("A", Some(base))]
            )
            .await,
            [ChangeResult::Applied]
        );
        assert_eq!(backend.value("A", "main"), Some(Some("x".into())));
    }

    #[tokio::test]
    async fn copy_conflicts_on_stale_base() {
        let stale = in_main("A", "older").meta.version;
        let backend = Memory::with(vec![var("A", Some("x")), in_main("A", "old")]);
        assert!(matches!(
            apply(
                &backend,
                "1",
                &Recorded::default(),
                &[copy("A", Some(stale))]
            )
            .await[0],
            ChangeResult::Conflict { .. }
        ));
    }

    #[tokio::test]
    async fn copy_of_hidden_source_is_invalid() {
        let hidden = Variable::new(
            "S",
            "develop",
            VariableKind::Env,
            Flags {
                hidden: true,
                ..Flags::default()
            },
            None,
        );
        let backend = Memory::with(vec![hidden]);
        assert!(matches!(
            apply(&backend, "1", &Recorded::default(), &[copy("S", None)]).await[0],
            ChangeResult::Invalid { .. }
        ));
        assert_eq!(*backend.writes.lock().unwrap(), 0);
    }

    #[tokio::test]
    async fn copy_of_missing_source_fails() {
        let backend = Memory::default();
        assert!(matches!(
            apply(&backend, "1", &Recorded::default(), &[copy("A", None)]).await[0],
            ChangeResult::Failed {
                error: Error::NotFound(_)
            }
        ));
    }

    #[tokio::test]
    async fn capture_records_targets_before_apply() {
        let mut hidden = var("S", None);
        hidden.meta.flags.hidden = true;
        let backend = Memory::with(vec![var("A", Some("a")), hidden]);
        let changes = [
            update("A", "b", "a"),
            Change::Create {
                var: var("N", Some("n")),
            },
            Change::Delete {
                key: "S".into(),
                scope: "develop".into(),
                base_version: "v".into(),
            },
            copy("A", None),
            update("A", "c", "a"),
        ];
        let entries = capture(&backend, "1", &changes).await.unwrap();
        let flags = Flags::default();
        assert_eq!(
            entries,
            [
                SnapshotEntry {
                    key: "A".into(),
                    scope: "develop".into(),
                    state: EntryState::Present {
                        kind: VariableKind::Env,
                        flags,
                        value: "a".into()
                    },
                },
                SnapshotEntry {
                    key: "N".into(),
                    scope: "develop".into(),
                    state: EntryState::Absent,
                },
                SnapshotEntry {
                    key: "S".into(),
                    scope: "develop".into(),
                    state: EntryState::Hidden {
                        kind: VariableKind::Env,
                        flags: Flags {
                            hidden: true,
                            ..flags
                        },
                    },
                },
                SnapshotEntry {
                    key: "A".into(),
                    scope: "main".into(),
                    state: EntryState::Absent,
                },
            ]
        );
        assert_eq!(*backend.writes.lock().unwrap(), 0);
    }

    #[tokio::test]
    async fn capture_fails_when_server_unreadable() {
        let backend = Memory {
            fail_get: true,
            ..Memory::with(vec![var("A", Some("a"))])
        };
        assert!(matches!(
            capture(&backend, "1", &[update("A", "b", "a")]).await,
            Err(Error::Network(_))
        ));
    }

    #[tokio::test]
    async fn restore_recreates_absent_variable() {
        let backend = Memory::default();
        let snapshots = recorded("A", present("old"));
        assert_eq!(
            apply(&backend, "1", &snapshots, &[restore("A", None)]).await,
            [ChangeResult::Applied]
        );
        let restored = backend.get("1", "A", "develop").await.unwrap();
        assert_eq!(restored.value.as_deref(), Some("old"));
        assert_eq!(restored.meta.kind, VariableKind::File);
        assert!(restored.meta.flags.protected);
    }

    #[tokio::test]
    async fn restore_overwrites_at_base() {
        let current = var("A", Some("new"));
        let base = current.meta.version.clone();
        let backend = Memory::with(vec![current]);
        let snapshots = recorded("A", present("old"));
        assert_eq!(
            apply(&backend, "1", &snapshots, &[restore("A", Some(base))]).await,
            [ChangeResult::Applied]
        );
        assert_eq!(backend.value("A", "develop"), Some(Some("old".into())));
    }

    #[tokio::test]
    async fn restore_conflicts_on_stale_base() {
        let backend = Memory::with(vec![var("A", Some("newer"))]);
        let snapshots = recorded("A", present("old"));
        let stale = base("A", "new");
        assert!(matches!(
            apply(&backend, "1", &snapshots, &[restore("A", Some(stale))]).await[0],
            ChangeResult::Conflict { .. }
        ));
        assert_eq!(*backend.writes.lock().unwrap(), 0);
    }

    #[tokio::test]
    async fn restore_of_absent_entry_deletes() {
        let current = var("A", Some("new"));
        let base = current.meta.version.clone();
        let backend = Memory::with(vec![current]);
        let snapshots = recorded("A", EntryState::Absent);
        assert_eq!(
            apply(&backend, "1", &snapshots, &[restore("A", Some(base))]).await,
            [ChangeResult::Applied]
        );
        assert_eq!(backend.value("A", "develop"), None);
    }

    #[tokio::test]
    async fn restore_of_absent_entry_when_already_absent_is_a_no_op() {
        let backend = Memory::default();
        let snapshots = recorded("A", EntryState::Absent);
        assert_eq!(
            apply(&backend, "1", &snapshots, &[restore("A", None)]).await,
            [ChangeResult::Applied]
        );
        assert_eq!(*backend.writes.lock().unwrap(), 0);
    }

    #[tokio::test]
    async fn restore_of_absent_entry_conflicts_when_recreated_since() {
        let backend = Memory::with(vec![var("A", Some("new"))]);
        let snapshots = recorded("A", EntryState::Absent);
        assert!(matches!(
            apply(&backend, "1", &snapshots, &[restore("A", None)]).await[0],
            ChangeResult::Conflict {
                current_version: Some(_)
            }
        ));
        assert_eq!(backend.value("A", "develop"), Some(Some("new".into())));
    }

    #[tokio::test]
    async fn restore_of_hidden_entry_is_invalid() {
        let backend = Memory::default();
        let snapshots = recorded(
            "S",
            EntryState::Hidden {
                kind: VariableKind::Env,
                flags: Flags::default(),
            },
        );
        let results = apply(&backend, "1", &snapshots, &[restore("S", None)]).await;
        let ChangeResult::Invalid { issues } = &results[0] else {
            panic!("{results:?}");
        };
        assert_eq!(
            issues[0].message,
            "Hidden values weren't captured, so this can't be restored."
        );
        assert_eq!(*backend.writes.lock().unwrap(), 0);
    }

    #[tokio::test]
    async fn restore_of_missing_entry_fails() {
        let backend = Memory::default();
        assert!(matches!(
            apply(&backend, "1", &Recorded::default(), &[restore("A", None)]).await[0],
            ChangeResult::Failed {
                error: Error::NotFound(_)
            }
        ));
    }

    #[tokio::test]
    async fn restore_validates_recorded_value() {
        let backend = Memory::default();
        let snapshots = recorded(
            "A",
            EntryState::Present {
                kind: VariableKind::Env,
                flags: Flags {
                    masked: true,
                    ..Flags::default()
                },
                value: "short".into(),
            },
        );
        assert!(matches!(
            apply(&backend, "1", &snapshots, &[restore("A", None)]).await[0],
            ChangeResult::Invalid { .. }
        ));
    }

    #[tokio::test]
    async fn capture_records_restore_target() {
        let backend = Memory::with(vec![var("A", Some("a"))]);
        let entries = capture(&backend, "1", &[restore("A", None)]).await.unwrap();
        assert_eq!(entries[0].key, "A");
        assert_eq!(entries[0].scope, "develop");
    }
}
