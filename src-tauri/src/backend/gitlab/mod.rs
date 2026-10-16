mod dto;

use std::time::Duration;

use super::Backend;
use crate::error::Error;
use crate::model::{Collection, CollectionRef, Variable};
use async_trait::async_trait;
use reqwest::{Method, RequestBuilder, Response, StatusCode, Url};

/// GitLab REST API v4 client for project and group CI/CD variables.
pub struct GitLab {
    base_url: String,
    token: String,
    client: reqwest::Client,
}

impl GitLab {
    /// @param base_url instance root, e.g. `https://gitlab.example.test`
    /// @param ca_pem extra root certificate for self-hosted instances
    pub fn new(base_url: &str, token: String, ca_pem: Option<&str>) -> Result<Self, Error> {
        let mut builder = reqwest::Client::builder().timeout(Duration::from_secs(30));
        if let Some(pem) = ca_pem {
            let certs = reqwest::Certificate::from_pem_bundle(pem.as_bytes())
                .ok()
                .filter(|certs| !certs.is_empty())
                .ok_or_else(|| Error::Validation("invalid CA certificate".into()))?;
            for cert in certs {
                builder = builder.add_root_certificate(cert);
            }
        }
        let client = builder
            .build()
            .map_err(|e| Error::Internal(e.to_string()))?;
        let base_url = base_url.trim_end_matches('/');
        match Url::parse(base_url) {
            Ok(url) if matches!(url.scheme(), "http" | "https") => {}
            _ => {
                return Err(Error::Validation(
                    "GitLab URL must start with https://".into(),
                ));
            }
        }
        Ok(Self {
            base_url: base_url.to_owned(),
            token,
            client,
        })
    }

    /// Returns the username the token belongs to.
    pub async fn current_user(&self) -> Result<String, Error> {
        let user: dto::User = self
            .send(self.request(Method::GET, &["user"]), None)
            .await?
            .json()
            .await
            .map_err(decode)?;
        Ok(user.username)
    }

    /// Searches projects the token is a member of.
    pub async fn search_projects(&self, query: &str) -> Result<Vec<CollectionRef>, Error> {
        let req = self.request(Method::GET, &["projects"]).query(&[
            ("membership", "true"),
            ("simple", "true"),
            ("per_page", "50"),
            ("search", query),
        ]);
        let projects: Vec<dto::Project> =
            self.send(req, None).await?.json().await.map_err(decode)?;
        Ok(projects.into_iter().map(Into::into).collect())
    }

    /// Searches groups the token is a member of, with any role.
    pub async fn search_groups(&self, query: &str) -> Result<Vec<CollectionRef>, Error> {
        let req = self.request(Method::GET, &["groups"]).query(&[
            ("min_access_level", "10"),
            ("per_page", "50"),
            ("search", query),
        ]);
        let groups: Vec<dto::Group> = self.send(req, None).await?.json().await.map_err(decode)?;
        Ok(groups.into_iter().map(Into::into).collect())
    }

    fn url(&self, segments: &[&str]) -> Url {
        let mut url = Url::parse(&format!("{}/api/v4", self.base_url)).expect("validated base url");
        url.path_segments_mut()
            .expect("http url has path")
            .extend(segments);
        url
    }

    fn request(&self, method: Method, segments: &[&str]) -> RequestBuilder {
        self.client
            .request(method, self.url(segments))
            .header("PRIVATE-TOKEN", &self.token)
    }

    /// Requests `<projects|groups>/<id>/variables[/<key>]`.
    fn variables(
        &self,
        method: Method,
        collection: &Collection,
        key: Option<&str>,
    ) -> RequestBuilder {
        let (kind, id) = match collection {
            Collection::Project { id } => ("projects", id),
            Collection::Group { id } => ("groups", id),
        };
        let id = id.to_string();
        let mut segments = vec![kind, id.as_str(), "variables"];
        segments.extend(key);
        self.request(method, &segments)
    }

    fn variable(
        &self,
        method: Method,
        collection: &Collection,
        key: &str,
        scope: &str,
    ) -> RequestBuilder {
        self.variables(method, collection, Some(key))
            .query(&[("filter[environment_scope]", scope)])
    }

    /// Sends a request and maps non-2xx statuses to [`Error`].
    ///
    /// @param secret a value to redact from any error message
    async fn send(&self, req: RequestBuilder, secret: Option<&str>) -> Result<Response, Error> {
        let res = req.send().await.map_err(network)?;
        let status = res.status();
        if status.is_success() {
            return Ok(res);
        }
        let body = res.text().await.unwrap_or_default();
        let detail = serde_json::from_str::<serde_json::Value>(&body)
            .ok()
            .and_then(|v| v.get("message").or_else(|| v.get("error")).cloned())
            .map(|m| {
                m.as_str()
                    .map(str::to_owned)
                    .unwrap_or_else(|| m.to_string())
            })
            .unwrap_or_default();
        let mut message = format!("{status} {detail}").trim().to_owned();
        if let Some(secret) = secret.filter(|s| !s.is_empty()) {
            message = message.replace(secret, "***");
        }
        Err(match status {
            StatusCode::UNAUTHORIZED => Error::Unauthorized(message),
            StatusCode::FORBIDDEN => Error::Forbidden(message),
            StatusCode::NOT_FOUND => Error::NotFound(message),
            StatusCode::CONFLICT => Error::Conflict(message),
            StatusCode::BAD_REQUEST | StatusCode::UNPROCESSABLE_ENTITY => {
                Error::Validation(message)
            }
            _ => Error::Network(message),
        })
    }
}

/// Maps a transport failure to [`Error::Network`], keeping the underlying cause (DNS, TLS, refused).
fn network(e: reqwest::Error) -> Error {
    let e = e.without_url();
    let mut message = e.to_string();
    let mut source = std::error::Error::source(&e);
    while let Some(cause) = source {
        message = format!("{message}: {cause}");
        source = cause.source();
    }
    Error::Network(message)
}

fn decode(e: reqwest::Error) -> Error {
    Error::Internal(format!("unexpected response: {}", e.without_url()))
}

#[async_trait]
impl Backend for GitLab {
    async fn list(&self, collection: &Collection) -> Result<Vec<Variable>, Error> {
        let mut vars = Vec::new();
        let mut page = "1".to_owned();
        loop {
            let req = self
                .variables(Method::GET, collection, None)
                .query(&[("per_page", "100"), ("page", page.as_str())]);
            let res = self.send(req, None).await?;
            let next = res
                .headers()
                .get("x-next-page")
                .and_then(|v| v.to_str().ok())
                .unwrap_or_default()
                .to_owned();
            let batch: Vec<dto::GitLabVariable> = res.json().await.map_err(decode)?;
            vars.extend(batch.into_iter().map(Variable::from));
            if next.is_empty() {
                return Ok(vars);
            }
            page = next;
        }
    }

    async fn get(
        &self,
        collection: &Collection,
        key: &str,
        scope: &str,
    ) -> Result<Variable, Error> {
        let req = self.variable(Method::GET, collection, key, scope);
        let var: Variable = self
            .send(req, None)
            .await?
            .json::<dto::GitLabVariable>()
            .await
            .map_err(decode)?
            .into();
        if var.meta.scope != scope {
            return Err(Error::NotFound(format!("{key} in {scope}")));
        }
        Ok(var)
    }

    async fn create(&self, collection: &Collection, var: &Variable) -> Result<(), Error> {
        let req = self
            .variables(Method::POST, collection, None)
            .json(&dto::VariableBody::new(var, true));
        self.send(req, var.value.as_deref()).await.map(drop)
    }

    async fn update(&self, collection: &Collection, var: &Variable) -> Result<(), Error> {
        let req = self
            .variable(Method::PUT, collection, &var.meta.key, &var.meta.scope)
            .json(&dto::VariableBody::new(var, false));
        self.send(req, var.value.as_deref()).await.map(drop)
    }

    async fn delete(&self, collection: &Collection, key: &str, scope: &str) -> Result<(), Error> {
        let req = self.variable(Method::DELETE, collection, key, scope);
        self.send(req, None).await.map(drop)
    }
}
