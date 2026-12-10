use std::collections::BTreeMap;
use std::fmt;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::error::{Error, Result};
use crate::profile::LaunchProfile;

/// Engine used to execute a role. The engine is chosen per role in the
/// runner configuration; nothing is hardcoded to a specific vendor.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Engine {
    #[default]
    Opencode,
    Claude,
    Codex,
}

#[allow(clippy::derivable_impls)]
impl fmt::Display for Engine {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Engine::Opencode => f.write_str("opencode"),
            Engine::Claude => f.write_str("claude"),
            Engine::Codex => f.write_str("codex"),
        }
    }
}

impl Engine {
    /// Lowercase engine name passed to Herdr (`--kind <opencode|claude|codex>`).
    pub fn as_str(&self) -> &'static str {
        match self {
            Engine::Opencode => "opencode",
            Engine::Claude => "claude",
            Engine::Codex => "codex",
        }
    }
}

/// Vertical configuration for a role: engine, agent and the file scope used
/// for the ownership audit.
#[derive(Debug, Clone, Deserialize, Default)]
pub struct VerticalConfig {
    /// Engine used to execute the role. Defaults to `opencode`.
    #[serde(default)]
    pub engine: Engine,
    /// Agent name passed to the engine (`--agent`).
    #[serde(default)]
    pub agent: Option<String>,
    /// Files the role may touch (ownership audit against `git status`).
    #[serde(default)]
    pub scope: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct RoleConfig {
    /// Engine binary to use. Defaults to `opencode`.
    #[serde(default)]
    pub engine: Engine,
    /// Agent name passed to the engine (`--agent`). Defaults to the role key.
    #[serde(default)]
    pub agent: Option<String>,
    /// Optional model passed to the engine.
    #[serde(default)]
    pub model: Option<String>,
    /// Optional path to a role brief (markdown) read into the prompt.
    #[serde(default)]
    pub role_file: Option<PathBuf>,
    /// Paths the role is allowed to modify, relative to the repository root.
    #[serde(default)]
    pub allowed_paths: Vec<String>,
    /// Extra environment variables for the agent process.
    #[serde(default)]
    pub env: BTreeMap<String, String>,
    /// Launch profile: the model flag and the session environment this role runs with. A compatible
    /// endpoint is one more profile, never a new provider in the code.
    #[serde(default)]
    pub profile: Option<LaunchProfile>,
}

impl RoleConfig {
    /// Agent name to pass to the engine.
    pub fn agent_name<'a>(&'a self, role: &'a str) -> &'a str {
        self.agent.as_deref().unwrap_or(role)
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct RunnerConfig {
    #[serde(default = "default_project")]
    pub project: String,
    #[serde(default = "default_worktree_root")]
    pub worktree_root: PathBuf,
    #[serde(default = "default_reports_dir")]
    pub reports_dir: PathBuf,
    #[serde(default = "default_timeout_seconds")]
    pub timeout_seconds: u64,
    /// Name reported to the control plane when claiming workflows.
    #[serde(default = "default_worker_name")]
    pub worker_name: String,
    /// Base URL of the Kepler control plane API.
    #[serde(default = "default_base_url")]
    pub base_url: String,
    #[serde(default)]
    pub roles: BTreeMap<String, RoleConfig>,
    /// Default paths every role may touch.
    #[serde(default)]
    pub default_allowed_paths: Vec<String>,
    /// QA commands run after the worker finishes; a task is done only when
    /// the worker and every QA command exit 0.
    #[serde(default)]
    pub qa_commands: Vec<String>,
}

fn default_project() -> String {
    "kepler".into()
}

fn default_worktree_root() -> PathBuf {
    PathBuf::from(".agents/worktrees")
}

fn default_reports_dir() -> PathBuf {
    PathBuf::from(".agents/reports")
}

fn default_timeout_seconds() -> u64 {
    900
}

fn default_worker_name() -> String {
    "kepler-runner".into()
}

fn default_base_url() -> String {
    "http://127.0.0.1:8080".into()
}

impl RunnerConfig {
    pub fn load(path: &Path) -> Result<Self> {
        let raw = std::fs::read_to_string(path).map_err(|source| Error::ConfigRead {
            path: path.to_path_buf(),
            source,
        })?;

        let config: RunnerConfig =
            serde_yaml::from_str(&raw).map_err(|source| Error::ConfigYaml {
                path: path.to_path_buf(),
                source,
            })?;

        if config.roles.is_empty() {
            return Err(Error::ConfigInvalid {
                path: path.to_path_buf(),
                message: "at least one role must be configured".into(),
            });
        }

        Ok(config)
    }

    pub fn from_file(path: &Path) -> Result<Self> {
        Self::load(path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn engine_defaults_to_opencode() {
        let config: RunnerConfig =
            serde_yaml::from_str("roles:\n  backend:\n    allowed_paths:\n      - \"crates/**\"\n")
                .expect("config should parse");

        assert_eq!(config.roles["backend"].engine, Engine::Opencode);
        assert_eq!(config.roles["backend"].agent_name("backend"), "backend");
        assert_eq!(config.timeout_seconds, 900);
        assert_eq!(config.worktree_root, PathBuf::from(".agents/worktrees"));
    }

    #[test]
    fn explicit_engine_and_agent_are_used() {
        let config: RunnerConfig = serde_yaml::from_str(
            "roles:\n  qa:\n    engine: claude\n    agent: reviewer\n    model: some-model\n    allowed_paths: []\n",
        )
        .expect("config should parse");

        assert_eq!(config.roles["qa"].engine, Engine::Claude);
        assert_eq!(config.roles["qa"].agent_name("qa"), "reviewer");
        assert_eq!(config.roles["qa"].model.as_deref(), Some("some-model"));
    }

    #[test]
    fn a_role_carries_its_launch_profile() {
        let config: RunnerConfig = serde_yaml::from_str(
            "roles:\n  qa:\n    allowed_paths: []\n    profile:\n      name: compatible endpoint\n      model: sonnet\n      env:\n        OPENAI_BASE_URL: http://127.0.0.1:1919/v1\n        OPENAI_API_KEY:\n          secret: KEPLER_QA_KEY\n",
        )
        .expect("a profile should parse");

        let profile = config.roles["qa"].profile.as_ref().expect("profile");
        assert_eq!(profile.model.as_deref(), Some("sonnet"));
        assert_eq!(profile.args(), vec!["--model", "sonnet"]);
        assert_eq!(
            profile.env["OPENAI_BASE_URL"],
            crate::profile::EnvValue::Literal("http://127.0.0.1:1919/v1".into())
        );
        assert_eq!(
            profile.env["OPENAI_API_KEY"],
            crate::profile::EnvValue::Secret {
                secret: "KEPLER_QA_KEY".into()
            }
        );
    }

    #[test]
    fn parses_all_engines() {
        for (raw, expected) in [
            ("opencode", Engine::Opencode),
            ("claude", Engine::Claude),
            ("codex", Engine::Codex),
        ] {
            let engine: Engine = serde_yaml::from_str(raw).expect("engine should parse");
            assert_eq!(engine, expected);
        }
    }
}
