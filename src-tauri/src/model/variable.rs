use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;
use specta::Type;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
pub enum VariableKind {
    Env,
    File,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Flags {
    pub protected: bool,
    pub masked: bool,
    pub hidden: bool,
    pub raw: bool,
}

/// Variable metadata safe to send to the UI: it never carries the value.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct VariableMeta {
    pub key: String,
    pub scope: String,
    pub kind: VariableKind,
    pub flags: Flags,
    /// Fingerprint of kind, flags and value; changes whenever any of them changes on the server.
    pub version: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Variable {
    pub meta: VariableMeta,
    pub value: Option<String>,
}

impl Variable {
    /// Builds a variable and computes `meta.version`.
    pub fn new(
        key: &str,
        scope: &str,
        kind: VariableKind,
        flags: Flags,
        value: Option<String>,
    ) -> Self {
        Self {
            meta: VariableMeta {
                key: key.to_owned(),
                scope: scope.to_owned(),
                kind,
                flags,
                version: version(kind, flags, value.as_deref()),
            },
            value,
        }
    }
}

/// Per-run secret, so fingerprints can't be reversed by hashing guesses outside the app.
fn fingerprint_key() -> &'static [u8; 32] {
    static KEY: OnceLock<[u8; 32]> = OnceLock::new();
    KEY.get_or_init(|| {
        let mut key = [0; 32];
        getrandom::fill(&mut key).expect("OS random source unavailable");
        key
    })
}

/// Fingerprints a variable's state for conflict detection: HMAC-SHA256 under a per-run key.
///
/// A missing value (hidden variable) fingerprints differently from an empty one.
pub fn version(kind: VariableKind, flags: Flags, value: Option<&str>) -> String {
    let mut mac = Hmac::<Sha256>::new_from_slice(fingerprint_key()).expect("any key size");
    mac.update(format!("{kind:?}\0{flags:?}\0").as_bytes());
    match value {
        Some(value) => {
            mac.update(b"v");
            mac.update(value.as_bytes());
        }
        None => mac.update(b"-"),
    }
    hex::encode(mac.finalize().into_bytes())
}

#[cfg(test)]
mod tests {
    use sha2::{Digest, Sha256};

    use super::*;

    const ENV: VariableKind = VariableKind::Env;

    #[test]
    fn version_is_stable_for_same_state() {
        let flags = Flags::default();
        assert_eq!(
            version(ENV, flags, Some("x")),
            version(ENV, flags, Some("x"))
        );
    }

    #[test]
    fn version_changes_with_value_flags_and_kind() {
        let flags = Flags::default();
        let base = version(ENV, flags, Some("x"));
        assert_ne!(base, version(ENV, flags, Some("y")));
        assert_ne!(base, version(VariableKind::File, flags, Some("x")));
        let protected = Flags {
            protected: true,
            ..flags
        };
        assert_ne!(base, version(ENV, protected, Some("x")));
        assert_ne!(version(ENV, flags, Some("")), version(ENV, flags, None));
    }

    #[test]
    fn version_is_keyed() {
        let flags = Flags::default();
        let mut plain = Sha256::new();
        plain.update(format!("{ENV:?}\0{flags:?}\0").as_bytes());
        plain.update(b"vtrue");
        assert_ne!(
            version(ENV, flags, Some("true")),
            hex::encode(plain.finalize())
        );
    }
}
