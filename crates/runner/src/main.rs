//! `kepler-runner` entry point.
//!
//! Reads the runner configuration, connects to the Kepler control plane and
//! claims and runs workflows until none remain. Herdr worktree and pane
//! lifecycle is managed through the local socket API.

use std::collections::HashMap;
use std::env;
use std::path::PathBuf;
use std::time::Duration;
use tracing_subscriber::EnvFilter;

use kepler_runner::client::ControlPlaneClient;
use kepler_runner::config::RunnerConfig;
use kepler_runner::error::Result;
use kepler_runner::herdr_socket::Herdr;
use kepler_runner::permissions::Permissions;
use kepler_runner::runner::Runner;

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let config_path = env::var("KEPLER_RUNNER_CONFIG")
        .unwrap_or_else(|_| "config/runner/swarm.example.yaml".to_string());
    let config = RunnerConfig::from_file(&PathBuf::from(config_path))?;

    let base_url = env::var("KEPLER_API_BASE").unwrap_or_else(|_| config.base_url.clone());
    let timeout_secs = env::var("KEPLER_API_TIMEOUT_SECS")
        .ok()
        .and_then(|value| value.parse::<u64>().ok())
        .unwrap_or(30);
    let timeout = Duration::from_secs(timeout_secs);

    let token = env::var("KEPLER_API_TOKEN").ok();
    let client = ControlPlaneClient::new(&base_url, token, timeout)?;

    let worktree_root =
        env::var("KEPLER_WORKTREE_ROOT").unwrap_or_else(|_| ".cache/wt".to_string());
    let worker = env::var("KEPLER_RUNNER_WORKER").unwrap_or_else(|_| "kepler-runner".to_string());

    let mut allowed_paths: Vec<String> = config.default_allowed_paths.clone();
    for role in config.roles.values() {
        allowed_paths.extend(role.allowed_paths.clone());
    }
    let permissions = Permissions::new(allowed_paths);

    let default_timeout = Duration::from_secs(
        env::var("KEPLER_DEFAULT_TIMEOUT_SECS")
            .ok()
            .and_then(|value| value.parse::<u64>().ok())
            .unwrap_or(900),
    );

    let herdr = Herdr::new()?;

    let roles: HashMap<
        String,
        (
            kepler_runner::config::RoleConfig,
            Option<kepler_runner::config::VerticalConfig>,
        ),
    > = config
        .roles
        .into_iter()
        .map(|(key, role_cfg)| (key, (role_cfg, None)))
        .collect();

    let mut runner = Runner::new(
        client,
        permissions,
        PathBuf::from(worktree_root),
        worker,
        default_timeout,
        roles,
        herdr,
    );

    loop {
        let ran = runner.run_once().await?;
        if !ran {
            tracing::info!("no workflows available; runner idle");
            break;
        }
    }

    Ok(())
}
