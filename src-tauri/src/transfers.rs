use std::collections::{HashMap, HashSet};
use std::sync::Mutex;

use argon2::Argon2;
use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::Error;
use crate::model::{Change, Level, Variable, VariableMeta, validate};

const FORMAT: &str = "varden-variables-v1";
pub const MAX_ARCHIVE_BYTES: usize = 16 * 1024 * 1024;

#[derive(Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TransferSummary {
    pub id: String,
    pub variables: Vec<VariableMeta>,
}

#[derive(Default)]
struct Transfers {
    batches: HashMap<String, Vec<Variable>>,
    clipboard: Option<String>,
}

/// Immutable in-memory transfer batches. Values never cross the command boundary.
#[derive(Default)]
pub struct TransferStore(Mutex<Transfers>);

impl TransferStore {
    pub fn insert(
        &self,
        variables: Vec<Variable>,
        is_copy: bool,
    ) -> Result<TransferSummary, Error> {
        validate_batch(&variables)?;
        let summary = TransferSummary {
            id: uuid::Uuid::new_v4().to_string(),
            variables: variables.iter().map(|v| v.meta.clone()).collect(),
        };
        let mut store = self.0.lock().map_err(|_| internal())?;
        store.batches.insert(summary.id.clone(), variables);
        if is_copy {
            store.clipboard = Some(summary.id.clone());
        }
        Ok(summary)
    }

    pub fn clipboard(&self) -> Result<Option<TransferSummary>, Error> {
        let store = self.0.lock().map_err(|_| internal())?;
        Ok(store.clipboard.as_ref().and_then(|id| {
            store.batches.get(id).map(|variables| TransferSummary {
                id: id.clone(),
                variables: variables.iter().map(|v| v.meta.clone()).collect(),
            })
        }))
    }

    /// Resolves a transfer using stored metadata and values, never caller-supplied flags.
    pub fn resolve(&self, change: &Change) -> Result<Change, Error> {
        let Change::Transfer {
            transfer_id,
            meta,
            base_version,
        } = change
        else {
            return Ok(change.clone());
        };
        let store = self.0.lock().map_err(|_| internal())?;
        let var = store
            .batches
            .get(transfer_id)
            .and_then(|vars| {
                vars.iter()
                    .find(|v| v.meta.key == meta.key && v.meta.scope == meta.scope)
            })
            .cloned()
            .ok_or_else(|| Error::NotFound("Transfer expired. Copy or import again.".into()))?;
        Ok(match base_version {
            Some(base_version) => Change::Update {
                var,
                base_version: base_version.clone(),
            },
            None => Change::Create { var },
        })
    }
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Archive {
    format: String,
    salt: String,
    nonce: String,
    ciphertext: String,
}

fn internal() -> Error {
    Error::Internal("Variable transfer failed.".into())
}

fn invalid() -> Error {
    Error::Validation("Invalid archive or incorrect password.".into())
}

fn password_key(password: &str, salt: &[u8]) -> Result<[u8; 32], Error> {
    if password.chars().count() < 12 || password.len() > 1024 {
        return Err(Error::Validation(
            "Use a password of at least 12 characters (at most 1024 bytes).".into(),
        ));
    }
    let mut key = [0; 32];
    Argon2::default()
        .hash_password_into(password.as_bytes(), salt, &mut key)
        .map_err(|_| internal())?;
    Ok(key)
}

fn validate_batch(variables: &[Variable]) -> Result<(), Error> {
    if variables.is_empty() {
        return Err(Error::Validation(
            "Select at least one saved variable.".into(),
        ));
    }
    let mut targets = HashSet::new();
    for var in variables {
        if var.value.is_none() || var.meta.flags.hidden {
            return Err(Error::Validation(
                "Hidden or unavailable values cannot be transferred. Exclude them and try again."
                    .into(),
            ));
        }
        if var.meta.scope.trim().is_empty()
            || !targets.insert((&var.meta.key, &var.meta.scope))
            || validate(var).iter().any(|i| i.level == Level::Error)
        {
            return Err(Error::Validation(
                "Transfer contains invalid or duplicate variables.".into(),
            ));
        }
    }
    Ok(())
}

/// Encrypts values and metadata with Argon2id and authenticated XChaCha20-Poly1305.
pub fn encrypt(variables: &[Variable], password: &str) -> Result<String, Error> {
    validate_batch(variables)?;
    let json = serde_json::to_vec(variables).map_err(|_| internal())?;
    if json.len() > MAX_ARCHIVE_BYTES / 2 - 1024 {
        return Err(Error::Validation(
            "Export exceeds the 16 MiB archive limit.".into(),
        ));
    }
    let mut salt = [0; 16];
    let mut nonce = [0; 24];
    getrandom::fill(&mut salt).map_err(|_| internal())?;
    getrandom::fill(&mut nonce).map_err(|_| internal())?;
    let key = password_key(password, &salt)?;
    let ciphertext = XChaCha20Poly1305::new((&key).into())
        .encrypt(
            &XNonce::from(nonce),
            Payload {
                msg: &json,
                aad: FORMAT.as_bytes(),
            },
        )
        .map_err(|_| internal())?;
    serde_json::to_string(&Archive {
        format: FORMAT.into(),
        salt: hex::encode(salt),
        nonce: hex::encode(nonce),
        ciphertext: hex::encode(ciphertext),
    })
    .map_err(|_| internal())
}

/// Opens a bounded encrypted archive without returning parsing diagnostics containing input.
pub fn decrypt(content: &str, password: &str) -> Result<Vec<Variable>, Error> {
    if content.len() > MAX_ARCHIVE_BYTES {
        return Err(invalid());
    }
    let archive: Archive = serde_json::from_str(content).map_err(|_| invalid())?;
    if archive.format != FORMAT {
        return Err(invalid());
    }
    let salt: [u8; 16] = hex::decode(archive.salt)
        .map_err(|_| invalid())?
        .try_into()
        .map_err(|_| invalid())?;
    let nonce: [u8; 24] = hex::decode(archive.nonce)
        .map_err(|_| invalid())?
        .try_into()
        .map_err(|_| invalid())?;
    let ciphertext = hex::decode(archive.ciphertext).map_err(|_| invalid())?;
    let key = password_key(password, &salt)?;
    let json = XChaCha20Poly1305::new((&key).into())
        .decrypt(
            &XNonce::from(nonce),
            Payload {
                msg: &ciphertext,
                aad: FORMAT.as_bytes(),
            },
        )
        .map_err(|_| invalid())?;
    let variables: Vec<Variable> = serde_json::from_slice(&json).map_err(|_| invalid())?;
    validate_batch(&variables)?;
    Ok(variables
        .into_iter()
        .map(|v| {
            Variable::new(
                &v.meta.key,
                &v.meta.scope,
                v.meta.kind,
                v.meta.flags,
                v.value,
            )
        })
        .collect())
}

/// Saves an encrypted archive through a native file picker; cancellation writes nothing.
pub async fn save_archive(
    app: tauri::AppHandle,
    variables: Vec<Variable>,
    password: String,
) -> Result<bool, Error> {
    use std::io::Write;
    use tauri_plugin_dialog::DialogExt;
    use tauri_plugin_fs::{FsExt, OpenOptions};

    tauri::async_runtime::spawn_blocking(move || {
        let encrypted = encrypt(&variables, &password)?;
        let Some(path) = app
            .dialog()
            .file()
            .add_filter("Varden archive", &["varden"])
            .set_file_name("variables.varden")
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let mut options = OpenOptions::new();
        options.write(true).create(true).truncate(true);
        let mut file = app
            .fs()
            .open(path, options)
            .map_err(|_| Error::Internal("Could not open the export destination.".into()))?;
        file.write_all(encrypted.as_bytes())
            .and_then(|()| file.sync_all())
            .map_err(|_| Error::Internal("Could not save the encrypted archive.".into()))?;
        Ok(true)
    })
    .await
    .map_err(|_| Error::Internal("Export failed.".into()))?
}

/// Opens a native-selected archive with a bounded read; cancellation returns no batch.
pub async fn open_archive(
    app: tauri::AppHandle,
    password: String,
) -> Result<Option<Vec<Variable>>, Error> {
    use std::io::Read;
    use tauri_plugin_dialog::DialogExt;
    use tauri_plugin_fs::{FsExt, OpenOptions};

    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = app
            .dialog()
            .file()
            .add_filter("Varden archive", &["varden"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let mut options = OpenOptions::new();
        options.read(true);
        let file = app
            .fs()
            .open(path, options)
            .map_err(|_| Error::Internal("Could not open the archive.".into()))?;
        let mut content = String::new();
        file.take(MAX_ARCHIVE_BYTES as u64 + 1)
            .read_to_string(&mut content)
            .map_err(|_| Error::Validation("Could not read the archive.".into()))?;
        decrypt(&content, &password).map(Some)
    })
    .await
    .map_err(|_| Error::Internal("Import failed.".into()))?
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Flags, VariableKind};

    fn variable() -> Variable {
        Variable::new(
            "DEMO_TOKEN",
            "staging",
            VariableKind::File,
            Flags {
                raw: true,
                protected: true,
                ..Flags::default()
            },
            Some("demo-secret-value".into()),
        )
    }

    #[test]
    fn archive_round_trip_preserves_metadata_and_hides_plaintext() {
        let var = variable();
        let archive = encrypt(std::slice::from_ref(&var), "demo-password-123").unwrap();
        assert!(!archive.contains("demo-secret-value"));
        assert!(!archive.contains("DEMO_TOKEN"));
        assert_eq!(decrypt(&archive, "demo-password-123").unwrap(), [var]);
        assert!(decrypt(&archive, "wrong-password-123").is_err());
        let mut tampered: Archive = serde_json::from_str(&archive).unwrap();
        let first = u8::from_str_radix(&tampered.ciphertext[..2], 16).unwrap();
        tampered
            .ciphertext
            .replace_range(..2, &format!("{:02x}", first ^ 1));
        assert!(
            decrypt(
                &serde_json::to_string(&tampered).unwrap(),
                "demo-password-123"
            )
            .is_err()
        );
    }

    #[test]
    fn rejects_invalid_batches_and_archives_without_echoing_input() {
        assert!(encrypt(&[variable()], "short").is_err());
        assert!(encrypt(&[], "demo-password-123").is_err());
        assert!(encrypt(&[variable(), variable()], "demo-password-123").is_err());
        let mut hidden = variable();
        hidden.value = None;
        assert!(TransferStore::default().insert(vec![hidden], true).is_err());
        assert!(
            !decrypt("demo-secret-value", "demo-password-123")
                .unwrap_err()
                .to_string()
                .contains("demo-secret-value")
        );
        assert!(decrypt(&"x".repeat(MAX_ARCHIVE_BYTES + 1), "demo-password-123").is_err());
    }

    #[test]
    fn clipboard_replacement_keeps_staged_batches_immutable() {
        let store = TransferStore::default();
        let copied = store.insert(vec![variable()], true).unwrap();
        let mut meta = copied.variables[0].clone();
        meta.flags.raw = false;
        let change = Change::Transfer {
            transfer_id: copied.id.clone(),
            meta,
            base_version: Some("destination-version".into()),
        };
        let mut replacement = variable();
        replacement.value = Some("another-demo-value".into());
        store.insert(vec![replacement], true).unwrap();
        let Change::Update { var, base_version } = store.resolve(&change).unwrap() else {
            panic!("expected update")
        };
        assert_eq!(var, variable());
        assert_eq!(base_version, "destination-version");
        assert_ne!(store.clipboard().unwrap().unwrap().id, copied.id);
        assert!(
            !serde_json::to_string(&copied)
                .unwrap()
                .contains("demo-secret-value")
        );
    }
}
