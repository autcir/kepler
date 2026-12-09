use std::path::PathBuf;

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("failed to read config {path}: {source}")]
    ConfigRead {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("invalid config {path}: {message}")]
    ConfigInvalid { path: PathBuf, message: String },
    #[error("invalid YAML in {path}: {source}")]
    ConfigYaml {
        path: PathBuf,
        #[source]
        source: serde_yaml::Error,
    },
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("control plane request failed: {0}")]
    Http(#[from] reqwest::Error),
    #[error("control plane returned {status}: {body}")]
    ControlPlane { status: u16, body: String },
    #[error("control plane returned no result for {0}")]
    EmptyResponse(&'static str),
    #[error("KEPLER_API_TOKEN is not set; the runner needs a bearer token for the control plane")]
    MissingApiToken,
    #[error("git {command} failed: {message}")]
    Git { command: String, message: String },
    #[error("task failed: {0}")]
    Task(String),
    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("herdr {subcommand} failed: {message}")]
    Herdr { subcommand: String, message: String },
    #[error("herdr JSON parse error: {0}")]
    HerdrJson(serde_json::Error),
    #[error("task join error: {0}")]
    Join(#[from] tokio::task::JoinError),
}

pub type Result<T> = std::result::Result<T, Error>;
