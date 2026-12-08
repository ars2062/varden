use serde_json::json;
use varden_lib::commands::AppState;
use varden_lib::connections::ConnectionStore;
use varden_lib::error::Error;
use varden_lib::model::{
    Change, ChangeResult, Collection, CollectionKind, Flags, Variable, VariableKind,
};

const P7: Collection = Collection::Project { id: 7 };
use varden_lib::secrets::{MemoryStore, SecretStore};
use varden_lib::snapshots::{EntryState, SnapshotEntry, SnapshotStore, snapshot_key};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

struct Fixture {
    state: AppState,
    _dir: tempfile::TempDir,
}

fn fixture() -> Fixture {
    fixture_with(Box::new(MemoryStore::default()))
}

fn fixture_with(secrets: Box<dyn SecretStore>) -> Fixture {
    let dir = tempfile::tempdir().unwrap();
    Fixture {
        state: AppState {
            transfers: Default::default(),
            connections: ConnectionStore::new(dir.path().into()),
            secrets,
            snapshots: SnapshotStore::new(dir.path().join("snapshots")),
        },
        _dir: dir,
    }
}

/// Holds tokens but fails every access to the snapshot key.
#[derive(Default)]
struct NoSnapshotKey(MemoryStore);

impl SecretStore for NoSnapshotKey {
    fn set(&self, id: &str, secret: &str) -> Result<(), Error> {
        if id == "snapshot-key" {
            return Err(Error::Keychain("denied".into()));
        }
        self.0.set(id, secret)
    }
    fn get(&self, id: &str) -> Result<String, Error> {
        if id == "snapshot-key" {
            return Err(Error::Keychain("denied".into()));
        }
        self.0.get(id)
    }
    fn delete(&self, id: &str) -> Result<(), Error> {
        self.0.delete(id)
    }
}

fn update_api_url(value: &str) -> Change {
    let var = Variable::new(
        "API_URL",
        "*",
        VariableKind::Env,
        Flags::default(),
        Some(value.into()),
    );
    let base_version = Variable::new(
        "API_URL",
        "*",
        VariableKind::Env,
        Flags::default(),
        Some("https://example.test".into()),
    )
    .meta
    .version;
    Change::Update { var, base_version }
}

async fn writes(server: &MockServer) -> usize {
    server
        .received_requests()
        .await
        .unwrap()
        .iter()
        .filter(|r| r.method.as_str() != "GET")
        .count()
}

async fn gitlab(status: u16) -> MockServer {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/api/v4/user"))
        .respond_with(ResponseTemplate::new(status).set_body_json(json!({ "username": "demo" })))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path("/api/v4/projects/7/variables"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!([{
            "key": "API_URL", "value": "https://example.test", "variable_type": "env_var",
            "environment_scope": "*", "protected": false, "masked": false, "raw": false
        }])))
        .mount(&server)
        .await;
    Mock::given(method("PUT"))
        .and(path("/api/v4/projects/7/variables/API_URL"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({})))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path("/api/v4/projects/7/variables/API_URL"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "key": "API_URL", "value": "https://example.test", "variable_type": "env_var",
            "environment_scope": "*", "protected": false, "masked": false, "raw": false
        })))
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn add_connection_saves_and_stores_token() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    assert_eq!(
        f.state.connections.list().unwrap(),
        std::slice::from_ref(&c)
    );
    assert_eq!(f.state.secrets.get(&c.id).unwrap(), "glpat-demo");
}

#[tokio::test]
async fn add_connection_with_bad_token_saves_nothing() {
    let f = fixture();
    let server = gitlab(401).await;
    let err = f
        .state
        .add_connection("Demo".into(), server.uri(), "bad".into(), None)
        .await
        .unwrap_err();
    assert!(matches!(err, Error::Unauthorized(_)));
    assert!(f.state.connections.list().unwrap().is_empty());
}

#[tokio::test]
async fn remove_connection_deletes_token() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    f.state.remove_connection(&c.id).unwrap();
    assert!(f.state.connections.list().unwrap().is_empty());
    assert!(f.state.secrets.get(&c.id).is_err());
}

#[tokio::test]
async fn list_variables_returns_metadata_without_values() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    let vars = f.state.list_variables(&c.id, &P7).await.unwrap();
    assert_eq!(vars[0].key, "API_URL");
    assert!(!vars[0].version.is_empty());
    assert!(
        !serde_json::to_string(&vars)
            .unwrap()
            .contains("example.test")
    );
}

#[tokio::test]
async fn reveal_returns_value() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    let value = f
        .state
        .reveal_variable(&c.id, &P7, "API_URL", "*")
        .await
        .unwrap();
    assert_eq!(value.as_deref(), Some("https://example.test"));
}

#[tokio::test]
async fn missing_token_is_a_keychain_error() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    f.state.secrets.delete(&c.id).unwrap();
    let err = f.state.list_variables(&c.id, &P7).await.unwrap_err();
    assert!(matches!(err, Error::Keychain(_)), "{err:?}");
}

#[tokio::test]
async fn apply_snapshots_targets_first() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    let results = f
        .state
        .apply_changes(&c.id, &P7, &[update_api_url("https://new.example.test")])
        .await
        .unwrap();
    assert_eq!(results, [ChangeResult::Applied]);
    let key = snapshot_key(&*f.state.secrets).unwrap();
    let listed = f.state.snapshots.list(&key, &c.id, &P7).unwrap();
    assert_eq!(listed.len(), 1);
    let snapshot = f
        .state
        .snapshots
        .load(&key, &c.id, &P7, &listed[0].id)
        .unwrap();
    assert_eq!(
        snapshot.entries[0].state,
        EntryState::Present {
            kind: VariableKind::Env,
            flags: Flags::default(),
            value: "https://example.test".into(),
        }
    );
}

#[tokio::test]
async fn apply_without_snapshot_key_writes_nothing() {
    let f = fixture_with(Box::new(NoSnapshotKey::default()));
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    let err = f
        .state
        .apply_changes(&c.id, &P7, &[update_api_url("https://new.example.test")])
        .await
        .unwrap_err();
    assert!(matches!(err, Error::Keychain(_)), "{err:?}");
    assert_eq!(writes(&server).await, 0);
}

#[tokio::test]
async fn apply_with_unwritable_snapshot_dir_writes_nothing() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    std::fs::write(f._dir.path().join("snapshots"), b"not a directory").unwrap();
    assert!(
        f.state
            .apply_changes(&c.id, &P7, &[update_api_url("https://new.example.test")])
            .await
            .is_err()
    );
    assert_eq!(writes(&server).await, 0);
}

#[tokio::test]
async fn empty_apply_takes_no_snapshot() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    assert!(
        f.state
            .apply_changes(&c.id, &P7, &[])
            .await
            .unwrap()
            .is_empty()
    );
    let key = snapshot_key(&*f.state.secrets).unwrap();
    assert!(f.state.snapshots.list(&key, &c.id, &P7).unwrap().is_empty());
}

#[tokio::test]
async fn listing_snapshots_creates_no_key() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    assert!(f.state.list_snapshots(&c.id, &P7).unwrap().is_empty());
    assert!(matches!(
        f.state.secrets.get("snapshot-key"),
        Err(Error::NotFound(_))
    ));
}

#[tokio::test]
async fn restore_from_the_oldest_kept_snapshot_survives_retention() {
    let f = fixture();
    let server = gitlab(200).await;
    let c = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    let key = snapshot_key(&*f.state.secrets).unwrap();
    let entry = SnapshotEntry {
        key: "API_URL".into(),
        scope: "*".into(),
        state: EntryState::Present {
            kind: VariableKind::Env,
            flags: Flags::default(),
            value: "https://old.example.test".into(),
        },
    };
    let oldest = f
        .state
        .snapshots
        .save_at(1, &key, &c.id, &P7, vec![entry])
        .unwrap();
    for i in 1..50 {
        f.state
            .snapshots
            .save_at(1_000 + i, &key, &c.id, &P7, vec![])
            .unwrap();
    }
    let current = f.state.list_variables(&c.id, &P7).await.unwrap();
    let restore = Change::Restore {
        snapshot_id: oldest.id,
        key: "API_URL".into(),
        scope: "*".into(),
        base_version: Some(current[0].version.clone()),
    };
    assert_eq!(
        f.state.apply_changes(&c.id, &P7, &[restore]).await.unwrap(),
        [ChangeResult::Applied]
    );
    assert_eq!(f.state.snapshots.list(&key, &c.id, &P7).unwrap().len(), 50);
}

async fn connected(f: &Fixture, server: &MockServer) -> String {
    f.state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap()
        .id
}

async fn mount_search(server: &MockServer, projects: u16, groups: u16) {
    Mock::given(method("GET"))
        .and(path("/api/v4/projects"))
        .respond_with(
            ResponseTemplate::new(projects)
                .set_body_json(json!([{ "id": 7, "path_with_namespace": "demo/web-app" }])),
        )
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path("/api/v4/groups"))
        .respond_with(
            ResponseTemplate::new(groups)
                .set_body_json(json!([{ "id": 12, "full_path": "demo/platform" }])),
        )
        .mount(server)
        .await;
}

#[tokio::test]
async fn search_lists_groups_then_projects() {
    let f = fixture();
    let server = gitlab(200).await;
    mount_search(&server, 200, 200).await;
    let id = connected(&f, &server).await;
    let results = f.state.search(&id, "web").await.unwrap();
    let found: Vec<_> = results.items.iter().map(|r| r.collection).collect();
    assert_eq!(found, [Collection::Group { id: 12 }, P7]);
    assert!(results.failed.is_empty());
}

#[tokio::test]
async fn search_returns_partial_results() {
    let f = fixture();
    let server = gitlab(200).await;
    mount_search(&server, 200, 500).await;
    let id = connected(&f, &server).await;
    let results = f.state.search(&id, "web").await.unwrap();
    assert_eq!(results.items.len(), 1);
    assert_eq!(results.items[0].collection, P7);
    assert_eq!(results.failed.len(), 1);
    assert_eq!(results.failed[0].kind, CollectionKind::Group);
}

#[tokio::test]
async fn search_fails_when_both_fail() {
    let f = fixture();
    let server = gitlab(200).await;
    mount_search(&server, 500, 500).await;
    let id = connected(&f, &server).await;
    assert!(f.state.search(&id, "web").await.is_err());
}

#[tokio::test]
async fn group_apply_snapshots_under_group() {
    let f = fixture();
    let server = gitlab(200).await;
    let body = json!({
        "key": "API_URL", "value": "https://example.test", "variable_type": "env_var",
        "environment_scope": "*", "protected": false, "masked": false, "raw": false
    });
    Mock::given(method("GET"))
        .and(path("/api/v4/groups/12/variables/API_URL"))
        .respond_with(ResponseTemplate::new(200).set_body_json(body))
        .mount(&server)
        .await;
    Mock::given(method("PUT"))
        .and(path("/api/v4/groups/12/variables/API_URL"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({})))
        .expect(1)
        .mount(&server)
        .await;
    let id = connected(&f, &server).await;
    let group = Collection::Group { id: 12 };
    assert_eq!(
        f.state
            .apply_changes(&id, &group, &[update_api_url("https://new.example.test")])
            .await
            .unwrap(),
        [ChangeResult::Applied]
    );
    assert_eq!(f.state.list_snapshots(&id, &group).unwrap().len(), 1);
    assert!(f.state.list_snapshots(&id, &P7).unwrap().is_empty());
}

#[tokio::test]
async fn transfer_reads_saved_values_and_rejects_stale_selection() {
    let f = fixture();
    let server = gitlab(200).await;
    let connection = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    let targets = f.state.list_variables(&connection.id, &P7).await.unwrap();
    let variables = f
        .state
        .transfer_variables(&connection.id, &P7, &targets)
        .await
        .unwrap();
    let copied = f.state.transfers.insert(variables, true).unwrap();
    assert!(
        !serde_json::to_string(&copied)
            .unwrap()
            .contains("https://example.test")
    );
    let mut stale = targets;
    stale[0].version = "stale".into();
    assert!(matches!(
        f.state
            .transfer_variables(&connection.id, &P7, &stale)
            .await,
        Err(Error::Conflict(_))
    ));
    assert_eq!(writes(&server).await, 0);
}

#[tokio::test]
async fn transfer_apply_uses_destination_conflicts_and_snapshots() {
    let f = fixture();
    let server = gitlab(200).await;
    let connection = f
        .state
        .add_connection("Demo".into(), server.uri(), "glpat-demo".into(), None)
        .await
        .unwrap();
    let targets = f.state.list_variables(&connection.id, &P7).await.unwrap();
    let source = Variable::new(
        "API_URL",
        "*",
        VariableKind::Env,
        Flags::default(),
        Some("https://copied.example.test".into()),
    );
    let copied = f.state.transfers.insert(vec![source], true).unwrap();
    let transfer = |base_version| Change::Transfer {
        transfer_id: copied.id.clone(),
        meta: copied.variables[0].clone(),
        base_version,
    };
    let results = f
        .state
        .apply_changes(&connection.id, &P7, &[transfer(None)])
        .await
        .unwrap();
    assert!(matches!(results[0], ChangeResult::Conflict { .. }));
    assert_eq!(writes(&server).await, 0);
    let results = f
        .state
        .apply_changes(
            &connection.id,
            &P7,
            &[transfer(Some(targets[0].version.clone()))],
        )
        .await
        .unwrap();
    assert_eq!(results, [ChangeResult::Applied]);
    let requests = server.received_requests().await.unwrap();
    let request = requests.iter().find(|r| r.method == "PUT").unwrap();
    assert_eq!(
        request.body_json::<serde_json::Value>().unwrap()["value"],
        "https://copied.example.test"
    );
    let snapshots = f.state.list_snapshots(&connection.id, &P7).unwrap();
    assert!(!snapshots.is_empty());
    let key = snapshot_key(f.state.secrets.as_ref()).unwrap();
    let snapshot = f
        .state
        .snapshots
        .load(&key, &connection.id, &P7, &snapshots[0].id)
        .unwrap();
    assert!(
        matches!(&snapshot.entries[0].state, EntryState::Present { value, .. } if value == "https://example.test")
    );
}
