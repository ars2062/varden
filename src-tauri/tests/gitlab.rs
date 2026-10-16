use serde_json::{Value, json};
use varden_lib::backend::Backend;
use varden_lib::backend::gitlab::GitLab;
use varden_lib::error::Error;
use varden_lib::model::{Collection, CollectionRef, Flags, Variable, VariableKind};
use wiremock::matchers::{header, method, path, query_param};
use wiremock::{Mock, MockServer, Request, ResponseTemplate};

const VARS: &str = "/api/v4/projects/1/variables";
const P1: Collection = Collection::Project { id: 1 };
const G12: Collection = Collection::Group { id: 12 };

fn gitlab_var(key: &str, scope: &str, value: Option<&str>) -> Value {
    json!({
        "key": key,
        "value": value,
        "variable_type": "env_var",
        "environment_scope": scope,
        "protected": false,
        "masked": false,
        "hidden": value.is_none(),
        "raw": false,
    })
}

fn client(server: &MockServer) -> GitLab {
    GitLab::new(&server.uri(), "glpat-demo".into(), None).unwrap()
}

fn demo(value: Option<&str>) -> Variable {
    Variable::new(
        "API_URL",
        "develop",
        VariableKind::Env,
        Flags::default(),
        value.map(Into::into),
    )
}

#[tokio::test]
async fn list_follows_pagination() {
    let server = MockServer::start().await;
    let page1: Vec<_> = (0..100)
        .map(|i| gitlab_var(&format!("K{i}"), "*", Some("v")))
        .collect();
    let page2: Vec<_> = (0..5)
        .map(|i| gitlab_var(&format!("L{i}"), "*", Some("v")))
        .collect();
    Mock::given(method("GET"))
        .and(path(VARS))
        .and(query_param("page", "1"))
        .and(query_param("per_page", "100"))
        .and(header("PRIVATE-TOKEN", "glpat-demo"))
        .respond_with(
            ResponseTemplate::new(200)
                .set_body_json(page1)
                .insert_header("x-next-page", "2"),
        )
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path(VARS))
        .and(query_param("page", "2"))
        .respond_with(
            ResponseTemplate::new(200)
                .set_body_json(page2)
                .insert_header("x-next-page", ""),
        )
        .mount(&server)
        .await;

    let vars = client(&server).list(&P1).await.unwrap();

    assert_eq!(vars.len(), 105);
    assert_eq!(vars[0].meta.kind, VariableKind::Env);
    assert_eq!(vars[0].value.as_deref(), Some("v"));
}

#[tokio::test]
async fn update_targets_one_scope() {
    let server = MockServer::start().await;
    Mock::given(method("PUT"))
        .and(path(format!("{VARS}/API_URL")))
        .and(query_param("filter[environment_scope]", "develop"))
        .respond_with(ResponseTemplate::new(200).set_body_json(gitlab_var(
            "API_URL",
            "develop",
            Some("x"),
        )))
        .expect(1)
        .mount(&server)
        .await;

    client(&server).update(&P1, &demo(Some("x"))).await.unwrap();
}

#[tokio::test]
async fn delete_targets_one_scope() {
    let server = MockServer::start().await;
    Mock::given(method("DELETE"))
        .and(path(format!("{VARS}/API_URL")))
        .and(query_param("filter[environment_scope]", "develop"))
        .respond_with(ResponseTemplate::new(204))
        .expect(1)
        .mount(&server)
        .await;

    client(&server)
        .delete(&P1, "API_URL", "develop")
        .await
        .unwrap();
}

#[tokio::test]
async fn get_targets_one_scope() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path(format!("{VARS}/API_URL")))
        .and(query_param("filter[environment_scope]", "develop"))
        .respond_with(ResponseTemplate::new(200).set_body_json(gitlab_var(
            "API_URL",
            "develop",
            Some("x"),
        )))
        .expect(1)
        .mount(&server)
        .await;

    let var = client(&server)
        .get(&P1, "API_URL", "develop")
        .await
        .unwrap();
    assert_eq!(var.meta.scope, "develop");
}

#[tokio::test]
async fn create_sends_scope_and_flags_in_body() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path(VARS))
        .respond_with(ResponseTemplate::new(201).set_body_json(gitlab_var(
            "API_URL",
            "develop",
            Some("x"),
        )))
        .expect(1)
        .mount(&server)
        .await;

    client(&server).create(&P1, &demo(Some("x"))).await.unwrap();

    let body: Value = server.received_requests().await.unwrap()[0]
        .body_json()
        .unwrap();
    assert_eq!(body["key"], "API_URL");
    assert_eq!(body["value"], "x");
    assert_eq!(body["environment_scope"], "develop");
    assert_eq!(body["variable_type"], "env_var");
}

#[tokio::test]
async fn hidden_value_is_none() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path(VARS))
        .respond_with(
            ResponseTemplate::new(200).set_body_json(vec![gitlab_var("SECRET", "*", None)]),
        )
        .mount(&server)
        .await;

    let vars = client(&server).list(&P1).await.unwrap();

    assert_eq!(vars[0].value, None);
    assert!(vars[0].meta.flags.hidden);
}

#[tokio::test]
async fn update_without_value_omits_field() {
    let server = MockServer::start().await;
    Mock::given(method("PUT"))
        .respond_with(
            ResponseTemplate::new(200).set_body_json(gitlab_var("API_URL", "develop", None)),
        )
        .mount(&server)
        .await;

    client(&server).update(&P1, &demo(None)).await.unwrap();

    let requests: Vec<Request> = server.received_requests().await.unwrap();
    let body: Value = requests[0].body_json().unwrap();
    assert!(body.get("value").is_none());
}

#[tokio::test]
async fn key_is_path_encoded() {
    let server = MockServer::start().await;
    Mock::given(method("DELETE"))
        .and(path(format!("{VARS}/A_B")))
        .respond_with(ResponseTemplate::new(204))
        .expect(1)
        .mount(&server)
        .await;

    client(&server)
        .delete(&P1, "A_B", "review/*")
        .await
        .unwrap();

    let url = &server.received_requests().await.unwrap()[0].url;
    assert_eq!(
        url.query_pairs()
            .find(|(k, _)| k == "filter[environment_scope]")
            .unwrap()
            .1,
        "review/*"
    );
}

#[tokio::test]
async fn unauthorized_maps_to_error() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .respond_with(
            ResponseTemplate::new(401).set_body_json(json!({ "message": "401 Unauthorized" })),
        )
        .mount(&server)
        .await;

    let err = client(&server).list(&P1).await.unwrap_err();
    assert!(matches!(err, Error::Unauthorized(_)), "{err:?}");
}

#[tokio::test]
async fn conflict_maps_to_error() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(409).set_body_json(json!({ "message": "exists" })))
        .mount(&server)
        .await;

    let err = client(&server)
        .create(&P1, &demo(Some("x")))
        .await
        .unwrap_err();
    assert!(matches!(err, Error::Conflict(_)), "{err:?}");
}

#[tokio::test]
async fn error_message_never_contains_value() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .respond_with(
            ResponseTemplate::new(400)
                .set_body_json(json!({ "message": { "value": ["is invalid"] } })),
        )
        .mount(&server)
        .await;

    let err = client(&server)
        .create(&P1, &demo(Some("super-secret-value")))
        .await
        .unwrap_err();
    assert!(matches!(err, Error::Validation(_)), "{err:?}");
    assert!(!format!("{err:?}").contains("super-secret-value"));
}

#[tokio::test]
async fn network_error_maps_to_error() {
    let gitlab = GitLab::new("http://127.0.0.1:1", "glpat-demo".into(), None).unwrap();
    let err = gitlab.list(&P1).await.unwrap_err();
    let Error::Network(message) = &err else {
        panic!("{err:?}")
    };
    assert!(message.to_lowercase().contains("connect"), "{message}");
}

#[tokio::test]
async fn current_user_returns_username() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/api/v4/user"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "username": "demo" })))
        .mount(&server)
        .await;

    assert_eq!(client(&server).current_user().await.unwrap(), "demo");
}

#[tokio::test]
async fn search_projects_lists_memberships() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/api/v4/projects"))
        .and(query_param("membership", "true"))
        .and(query_param("search", "web"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!([
            { "id": 7, "path_with_namespace": "demo/web" }
        ])))
        .mount(&server)
        .await;

    let projects = client(&server).search_projects("web").await.unwrap();
    assert_eq!(
        projects,
        [CollectionRef {
            collection: Collection::Project { id: 7 },
            path: "demo/web".into(),
        }]
    );
}

#[tokio::test]
async fn search_groups_lists_member_groups() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/api/v4/groups"))
        .and(query_param("search", "web"))
        .and(query_param("min_access_level", "10"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!([
            { "id": 12, "full_path": "demo/platform" }
        ])))
        .mount(&server)
        .await;

    let groups = client(&server).search_groups("web").await.unwrap();
    assert_eq!(
        groups,
        [CollectionRef {
            collection: G12,
            path: "demo/platform".into(),
        }]
    );
}

#[tokio::test]
async fn group_list_uses_group_path() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/api/v4/groups/12/variables"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!([gitlab_var(
            "API_URL",
            "*",
            Some("x")
        )])))
        .mount(&server)
        .await;

    let vars = client(&server).list(&G12).await.unwrap();
    assert_eq!(vars[0].meta.key, "API_URL");
}

#[tokio::test]
async fn group_update_targets_one_scope() {
    let server = MockServer::start().await;
    Mock::given(method("PUT"))
        .and(path("/api/v4/groups/12/variables/API_URL"))
        .and(query_param("filter[environment_scope]", "develop"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({})))
        .expect(1)
        .mount(&server)
        .await;

    client(&server)
        .update(&G12, &demo(Some("x")))
        .await
        .unwrap();
}

#[tokio::test]
async fn get_rejects_other_scope() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path(format!("{VARS}/API_URL")))
        .respond_with(ResponseTemplate::new(200).set_body_json(gitlab_var(
            "API_URL",
            "*",
            Some("x"),
        )))
        .mount(&server)
        .await;

    let err = client(&server)
        .get(&P1, "API_URL", "main")
        .await
        .unwrap_err();
    assert!(matches!(err, Error::NotFound(_)), "{err:?}");
}

#[tokio::test]
async fn missing_scope_reads_as_star() {
    let server = MockServer::start().await;
    let mut body = gitlab_var("API_URL", "*", Some("x"));
    body.as_object_mut().unwrap().remove("environment_scope");
    Mock::given(method("GET"))
        .and(path(format!("{VARS}/API_URL")))
        .respond_with(ResponseTemplate::new(200).set_body_json(body))
        .mount(&server)
        .await;

    let var = client(&server).get(&P1, "API_URL", "*").await.unwrap();
    assert_eq!(var.meta.scope, "*");
}

#[test]
fn invalid_ca_is_rejected() {
    assert!(GitLab::new("https://gitlab.example.test", "t".into(), Some("not a pem")).is_err());
}

#[test]
fn invalid_base_url_is_rejected() {
    assert!(GitLab::new("gitlab.example.test", "t".into(), None).is_err());
    assert!(GitLab::new("ftp://gitlab.example.test", "t".into(), None).is_err());
}
