use crate::backend::Backend;
use crate::error::Error;
use crate::model::{Change, ChangeResult, Level, validate};

/// Applies changes one by one, in order.
///
/// Each change is validated, then checked against the server's current value; a change whose
/// base no longer matches is reported as a conflict and not written. A failure does not stop
/// the remaining changes. Nothing is retried.
pub async fn apply(
    backend: &dyn Backend,
    collection: &str,
    changes: &[Change],
) -> Vec<ChangeResult> {
    let mut results = Vec::with_capacity(changes.len());
    for change in changes {
        results.push(apply_one(backend, collection, change).await);
    }
    results
}

async fn apply_one(backend: &dyn Backend, collection: &str, change: &Change) -> ChangeResult {
    if let Change::Create { var } | Change::Update { var, .. } = change {
        let issues = validate(var);
        if issues.iter().any(|i| i.level == Level::Error) {
            return ChangeResult::Invalid { issues };
        }
    }
    let (key, scope) = match change {
        Change::Create { var } | Change::Update { var, .. } => (&var.meta.key, &var.meta.scope),
        Change::Delete { key, scope, .. } => (key, scope),
    };
    let current = match backend.get(collection, key, scope).await {
        Ok(var) => Some(var.meta.value_hash),
        Err(Error::NotFound(_)) => None,
        Err(error) => return ChangeResult::Failed { error },
    };
    let written = match (change, current) {
        (Change::Create { var }, None) => backend.create(collection, var).await,
        (Change::Create { .. }, Some(current_hash)) => {
            return ChangeResult::Conflict { current_hash };
        }
        (Change::Update { .. }, None) => return ChangeResult::Conflict { current_hash: None },
        (Change::Delete { .. }, None) => return ChangeResult::Applied,
        (Change::Update { base_hash, .. } | Change::Delete { base_hash, .. }, Some(current))
            if current != *base_hash =>
        {
            return ChangeResult::Conflict {
                current_hash: current,
            };
        }
        (Change::Update { var, .. }, Some(_)) => backend.update(collection, var).await,
        (Change::Delete { key, scope, .. }, Some(_)) => {
            backend.delete(collection, key, scope).await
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
    use crate::model::{Flags, Variable, VariableKind, hash_value};

    #[derive(Default)]
    struct Memory {
        vars: Mutex<Vec<Variable>>,
        writes: Mutex<usize>,
        fail_write: Option<usize>,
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
            existing.meta.flags = var.meta.flags;
            if var.value.is_some() {
                existing.value = var.value.clone();
            }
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

    fn update(key: &str, value: &str, base: &str) -> Change {
        Change::Update {
            var: var(key, Some(value)),
            base_hash: Some(hash_value(base)),
        }
    }

    #[tokio::test]
    async fn applies_when_base_matches() {
        let backend = Memory::with(vec![var("A", Some("a"))]);
        let results = apply(&backend, "1", &[update("A", "b", "a")]).await;
        assert_eq!(results, [ChangeResult::Applied]);
        assert_eq!(backend.value("A", "develop"), Some(Some("b".into())));
    }

    #[tokio::test]
    async fn conflict_when_server_changed() {
        let backend = Memory::with(vec![var("A", Some("b"))]);
        let results = apply(&backend, "1", &[update("A", "c", "a")]).await;
        assert_eq!(
            results,
            [ChangeResult::Conflict {
                current_hash: Some(hash_value("b"))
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
            base_hash: Some(hash_value("a")),
        };
        assert!(matches!(
            apply(&backend, "1", &[stale]).await[0],
            ChangeResult::Conflict { .. }
        ));
        let fresh = Change::Delete {
            key: "A".into(),
            scope: "develop".into(),
            base_hash: Some(hash_value("b")),
        };
        assert_eq!(
            apply(&backend, "1", &[fresh]).await,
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
            base_hash: Some(hash_value("a")),
        };
        let results = apply(&backend, "1", &[change]).await;
        assert!(matches!(results[0], ChangeResult::Invalid { .. }));
        assert_eq!(*backend.writes.lock().unwrap(), 0);
    }

    #[tokio::test]
    async fn warnings_do_not_block() {
        let backend = Memory::with(vec![var("A", Some("a"))]);
        let results = apply(&backend, "1", &[update("A", "pa$word", "a")]).await;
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
        let results = apply(&backend, "1", &changes).await;
        assert_eq!(results[0], ChangeResult::Applied);
        assert!(matches!(results[1], ChangeResult::Failed { .. }));
        assert_eq!(results[2], ChangeResult::Applied);
    }

    #[tokio::test]
    async fn hidden_update_skips_value_check() {
        let mut hidden = var("S", None);
        hidden.meta.flags.hidden = true;
        let backend = Memory::with(vec![hidden.clone()]);
        hidden.meta.flags.protected = true;
        let change = Change::Update {
            var: hidden,
            base_hash: None,
        };
        assert_eq!(
            apply(&backend, "1", &[change]).await,
            [ChangeResult::Applied]
        );
        assert_eq!(backend.value("S", "develop"), Some(None));
    }
}
