use serde_json::json;
use varden_lib::commands::AppState;
use varden_lib::connections::ConnectionStore;
use varden_lib::error::Error;
use varden_lib::secrets::MemoryStore;
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

struct Fixture {
    state: AppState,
    _dir: tempfile::TempDir,
}

fn fixture() -> Fixture {
    let dir = tempfile::tempdir().unwrap();
    Fixture {
        state: AppState {
            connections: ConnectionStore::new(dir.path().into()),
            secrets: Box::new(MemoryStore::default()),
        },
        _dir: dir,
    }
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
    let vars = f.state.list_variables(&c.id, 7).await.unwrap();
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
        .reveal_variable(&c.id, 7, "API_URL", "*")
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
    let err = f.state.list_variables(&c.id, 7).await.unwrap_err();
    assert!(matches!(err, Error::Keychain(_)), "{err:?}");
}
