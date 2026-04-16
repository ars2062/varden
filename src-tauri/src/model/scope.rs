use std::collections::BTreeMap;

use super::VariableMeta;

/// Returns whether a GitLab environment scope `pattern` applies to environment `env`.
///
/// `*` in the pattern matches any run of characters, including none.
pub fn scope_matches(pattern: &str, env: &str) -> bool {
    let mut parts = pattern.split('*');
    let first = parts.next().unwrap_or_default();
    let Some(mut rest) = env.strip_prefix(first) else {
        return false;
    };
    let parts: Vec<&str> = parts.collect();
    let Some((last, middle)) = parts.split_last() else {
        return rest.is_empty();
    };
    for part in middle {
        match rest.find(part) {
            Some(i) => rest = &rest[i + part.len()..],
            None => return false,
        }
    }
    rest.len() >= last.len() && rest.ends_with(last)
}

/// Higher is more specific; `None` when the pattern does not apply.
fn specificity(pattern: &str, env: &str) -> Option<(u8, usize)> {
    if pattern == env {
        Some((2, pattern.len()))
    } else if pattern == "*" {
        Some((0, 0))
    } else if scope_matches(pattern, env) {
        Some((1, pattern.len()))
    } else {
        None
    }
}

/// Resolves the variables an environment receives: one entry per key.
///
/// Precedence: exact scope, then the longest non-`*` wildcard pattern, then `*`.
pub fn resolve<'a>(vars: &'a [VariableMeta], env: &str) -> Vec<&'a VariableMeta> {
    let mut best: BTreeMap<&str, (&VariableMeta, (u8, usize))> = BTreeMap::new();
    for var in vars {
        let Some(rank) = specificity(&var.scope, env) else {
            continue;
        };
        match best.get(var.key.as_str()) {
            Some((_, current)) if *current >= rank => {}
            _ => {
                best.insert(&var.key, (var, rank));
            }
        }
    }
    best.into_values().map(|(var, _)| var).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Flags, VariableKind};

    fn meta(key: &str, scope: &str) -> VariableMeta {
        VariableMeta {
            key: key.into(),
            scope: scope.into(),
            kind: VariableKind::Env,
            flags: Flags::default(),
            version: String::new(),
        }
    }

    #[test]
    fn scope_matches_star_exact_and_wildcards() {
        assert!(scope_matches("*", "develop"));
        assert!(scope_matches("develop", "develop"));
        assert!(scope_matches("review/*", "review/app"));
        assert!(!scope_matches("review/*", "develop"));
        assert!(scope_matches("prod-*", "prod-eu"));
        assert!(!scope_matches("develop", "develop-2"));
    }

    #[test]
    fn resolve_prefers_exact_over_wildcard_over_star() {
        let vars = [
            meta("API_URL", "*"),
            meta("API_URL", "review/*"),
            meta("API_URL", "review/app"),
        ];
        let scope_for = |env| resolve(&vars, env)[0].scope.clone();
        assert_eq!(scope_for("review/app"), "review/app");
        assert_eq!(scope_for("review/x"), "review/*");
        assert_eq!(scope_for("develop"), "*");
    }

    #[test]
    fn resolve_prefers_longest_wildcard() {
        let vars = [meta("A", "r*"), meta("A", "review/*")];
        assert_eq!(resolve(&vars, "review/x")[0].scope, "review/*");
    }

    #[test]
    fn resolve_omits_keys_without_match() {
        let vars = [meta("API_URL", "*"), meta("ONLY_MAIN", "main")];
        let keys: Vec<_> = resolve(&vars, "develop")
            .iter()
            .map(|v| v.key.clone())
            .collect();
        assert_eq!(keys, ["API_URL"]);
    }
}
