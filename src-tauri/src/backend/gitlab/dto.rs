use serde::{Deserialize, Serialize};

use crate::model::{Collection, CollectionRef, Flags, Variable, VariableKind};

#[derive(Deserialize)]
pub struct GitLabVariable {
    key: String,
    value: Option<String>,
    variable_type: String,
    #[serde(default = "all_scopes")]
    environment_scope: String,
    #[serde(default)]
    protected: bool,
    #[serde(default)]
    masked: bool,
    #[serde(default)]
    hidden: bool,
    #[serde(default)]
    raw: bool,
}

impl From<GitLabVariable> for Variable {
    fn from(v: GitLabVariable) -> Self {
        let kind = if v.variable_type == "file" {
            VariableKind::File
        } else {
            VariableKind::Env
        };
        let flags = Flags {
            protected: v.protected,
            masked: v.masked,
            hidden: v.hidden,
            raw: v.raw,
        };
        let value = if v.hidden { None } else { v.value };
        Variable::new(&v.key, &v.environment_scope, kind, flags, value)
    }
}

/// Request body for create and update.
#[derive(Serialize)]
pub struct VariableBody<'a> {
    key: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    value: Option<&'a str>,
    variable_type: &'static str,
    environment_scope: &'a str,
    protected: bool,
    masked: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    masked_and_hidden: Option<bool>,
    raw: bool,
}

impl<'a> VariableBody<'a> {
    /// `is_create` adds `masked_and_hidden`, which GitLab accepts only on create.
    pub fn new(var: &'a Variable, is_create: bool) -> Self {
        let flags = var.meta.flags;
        Self {
            key: &var.meta.key,
            value: var.value.as_deref(),
            variable_type: match var.meta.kind {
                VariableKind::Env => "env_var",
                VariableKind::File => "file",
            },
            environment_scope: &var.meta.scope,
            protected: flags.protected,
            masked: flags.masked || flags.hidden,
            masked_and_hidden: (is_create && flags.hidden).then_some(true),
            raw: flags.raw,
        }
    }
}

#[derive(Deserialize)]
pub struct User {
    pub username: String,
}

#[derive(Deserialize)]
pub struct Project {
    id: u32,
    path_with_namespace: String,
}

impl From<Project> for CollectionRef {
    fn from(p: Project) -> Self {
        Self {
            collection: Collection::Project { id: p.id },
            path: p.path_with_namespace,
        }
    }
}

#[derive(Deserialize)]
pub struct Group {
    id: u32,
    full_path: String,
}

impl From<Group> for CollectionRef {
    fn from(g: Group) -> Self {
        Self {
            collection: Collection::Group { id: g.id },
            path: g.full_path,
        }
    }
}

/// GitLab omits `environment_scope` where scopes don't apply; that means every environment.
fn all_scopes() -> String {
    "*".into()
}
