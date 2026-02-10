use serde::{Deserialize, Serialize};
use specta::Type;

use super::Variable;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
pub enum Level {
    Error,
    Warning,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct Issue {
    pub level: Level,
    pub field: &'static str,
    pub message: String,
}

/// Checks a variable against GitLab's key and masking rules.
///
/// Value rules are skipped when `var.value` is `None` (hidden or unchanged value).
pub fn validate(var: &Variable) -> Vec<Issue> {
    let mut issues = Vec::new();
    let key = &var.meta.key;
    if key.is_empty() || !key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        issues.push(error("key", "Use only letters, digits and _."));
    }
    let Some(value) = var.value.as_deref() else {
        return issues;
    };
    let flags = var.meta.flags;
    if flags.masked || flags.hidden {
        if value.len() < 8 {
            issues.push(error("value", "Masked values need at least 8 characters."));
        } else if !value.is_ascii() || value.chars().any(char::is_whitespace) {
            issues.push(error(
                "value",
                "Masked values must be one line of ASCII without spaces.",
            ));
        }
    }
    if !flags.raw && value.contains('$') {
        issues.push(Issue {
            level: Level::Warning,
            field: "value",
            message: "GitLab expands $ in this value. Mark it raw to keep it literal.".into(),
        });
    }
    issues
}

fn error(field: &'static str, message: &str) -> Issue {
    Issue {
        level: Level::Error,
        field,
        message: message.into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Flags, VariableKind};

    fn var(key: &str, value: &str, masked: bool, raw: bool) -> Variable {
        let flags = Flags {
            masked,
            raw,
            ..Flags::default()
        };
        Variable::new(key, "*", VariableKind::Env, flags, Some(value.into()))
    }

    fn levels(issues: &[Issue]) -> Vec<(Level, &'static str)> {
        issues.iter().map(|i| (i.level, i.field)).collect()
    }

    #[test]
    fn rejects_bad_key() {
        assert_eq!(
            levels(&validate(&var("API-URL", "x", false, false))),
            [(Level::Error, "key")]
        );
        assert_eq!(
            levels(&validate(&var("", "x", false, false))),
            [(Level::Error, "key")]
        );
    }

    #[test]
    fn masked_value_rules() {
        for value in ["short", "has space here", "line1\nline2", "ünïcode-value"] {
            assert_eq!(
                levels(&validate(&var("K", value, true, false))),
                [(Level::Error, "value")],
                "{value:?}"
            );
        }
    }

    #[test]
    fn unescaped_dollar_warns_unless_raw() {
        assert_eq!(
            levels(&validate(&var("K", "pa$$word", false, false))),
            [(Level::Warning, "value")]
        );
        assert!(validate(&var("K", "pa$$word", false, true)).is_empty());
    }

    #[test]
    fn valid_variable_has_no_issues() {
        assert!(validate(&var("API_URL", "https://example.test", false, false)).is_empty());
        assert!(validate(&var("TOKEN", "abcdefgh12345678", true, false)).is_empty());
    }

    #[test]
    fn missing_value_skips_value_rules() {
        let mut v = var("K", "", true, false);
        v.value = None;
        assert!(validate(&v).is_empty());
    }

    #[test]
    fn issue_messages_never_contain_value() {
        let issues = validate(&var("K", "pa$$word", false, false));
        assert!(issues.iter().all(|i| !i.message.contains("pa$$word")));
    }
}
