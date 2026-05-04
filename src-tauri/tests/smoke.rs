//! Read-only checks against a real GitLab instance. Never writes, never prints values.
//!
//! ```sh
//! VARDEN_SMOKE_URL=https://gitlab.example.test \
//! VARDEN_SMOKE_TOKEN=... \
//! VARDEN_SMOKE_PROJECT=group/project \
//! cargo test --test smoke -- --ignored --nocapture
//! ```

use std::collections::{BTreeMap, BTreeSet};

use varden_lib::backend::Backend;
use varden_lib::backend::gitlab::GitLab;
use varden_lib::model::{VariableKind, resolve};

fn env(name: &str) -> String {
    std::env::var(name).unwrap_or_else(|_| panic!("{name} is not set"))
}

#[tokio::test]
#[ignore = "needs a real GitLab; see module docs"]
async fn read_only_smoke() {
    let gitlab = GitLab::new(&env("VARDEN_SMOKE_URL"), env("VARDEN_SMOKE_TOKEN"), None).unwrap();
    let project_path = env("VARDEN_SMOKE_PROJECT");

    let user = gitlab.current_user().await.expect("current_user");
    println!("authenticated as {user}");

    let name = project_path.rsplit('/').next().unwrap();
    let projects = gitlab.search_projects(name).await.expect("search_projects");
    let project = projects
        .iter()
        .find(|p| p.path_with_namespace == project_path)
        .unwrap_or_else(|| {
            panic!(
                "{project_path} not in search results ({} found)",
                projects.len()
            )
        });
    println!("project id {}", project.id);
    let id = project.id.to_string();

    let vars = gitlab.list(&id).await.expect("list");
    let metas: Vec<_> = vars.iter().map(|v| v.meta.clone()).collect();
    let scopes: BTreeSet<_> = metas.iter().map(|m| m.scope.as_str()).collect();
    let mut per_key: BTreeMap<&str, usize> = BTreeMap::new();
    for m in &metas {
        *per_key.entry(m.key.as_str()).or_default() += 1;
    }
    let count = |f: &dyn Fn(&varden_lib::model::VariableMeta) -> bool| {
        metas.iter().filter(|m| f(m)).count()
    };
    println!("variables: {}", metas.len());
    println!("distinct keys: {}", per_key.len());
    println!(
        "keys in several scopes: {}",
        per_key.values().filter(|n| **n > 1).count()
    );
    println!("scopes: {scopes:?}");
    println!(
        "file: {}, protected: {}, masked: {}, hidden: {}, raw: {}",
        count(&|m| m.kind == VariableKind::File),
        count(&|m| m.flags.protected),
        count(&|m| m.flags.masked),
        count(&|m| m.flags.hidden),
        count(&|m| m.flags.raw),
    );
    for scope in scopes.iter().filter(|s| **s != "*") {
        println!(
            "resolved for {scope}: {} keys",
            resolve(&metas, scope).len()
        );
    }

    for var in vars.iter().filter(|v| v.meta.flags.hidden) {
        assert!(
            var.value.is_none(),
            "hidden {} returned a value",
            var.meta.key
        );
    }

    let Some(multi) = metas
        .iter()
        .find(|m| per_key[m.key.as_str()] > 1)
        .or(metas.first())
    else {
        println!("no variables; skipping single get");
        return;
    };
    let single = gitlab
        .get(&id, &multi.key, &multi.scope)
        .await
        .expect("get one scope");
    assert_eq!(single.meta.scope, multi.scope);
    assert_eq!(single.meta.version, multi.version, "get and list disagree");
    println!(
        "single-scope get ok ({} key(s) share that name)",
        per_key[multi.key.as_str()]
    );
}
