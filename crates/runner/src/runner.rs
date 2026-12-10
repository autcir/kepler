//! The Kepler agent run loop.
//!
//! Claim workflows from the control plane, run each one inside a git worktree
//! managed by the Herdr socket API, report the verdict back and move on.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::client::{ControlPlaneClient, WorkflowExecution};
use crate::config::{RoleConfig, VerticalConfig};
use crate::error::{Error, Result};
use crate::herdr_socket::Herdr;
use crate::permissions::Permissions;
use tracing::{error, info, warn};

/// Outcome reported back to the control plane for a workflow.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskVerdict {
    Ok,
    Failed,
}

/// The runner: claims workflows and runs them with Herdr-managed agents.
pub struct Runner {
    client: ControlPlaneClient,
    permissions: Permissions,
    worktree_root: PathBuf,
    worker: String,
    default_timeout: Duration,
    roles: HashMap<String, (RoleConfig, Option<VerticalConfig>)>,
    herdr: Herdr,
}

impl Runner {
    /// Build a runner from a loaded configuration.
    pub fn new(
        client: ControlPlaneClient,
        permissions: Permissions,
        worktree_root: PathBuf,
        worker: String,
        default_timeout: Duration,
        roles: HashMap<String, (RoleConfig, Option<VerticalConfig>)>,
        herdr: Herdr,
    ) -> Self {
        Self {
            client,
            permissions,
            worktree_root,
            worker,
            default_timeout,
            roles,
            herdr,
        }
    }

    /// Claim and run a single workflow. Returns `true` if a workflow was run.
    pub async fn run_once(&mut self) -> Result<bool> {
        let Some(workflow) = self.client.claim_next(&self.worker).await? else {
            return Ok(false);
        };

        let verdict = self.run_workflow(&workflow).await?;

        match verdict {
            TaskVerdict::Ok => {
                let _ = self
                    .client
                    .complete_workflow(workflow.id, workflow.attempt, "completed")
                    .await;
                info!("workflow {} completed", workflow.id);
            }
            TaskVerdict::Failed => {
                let _ = self
                    .client
                    .fail_workflow(workflow.id, workflow.attempt, "agent failed")
                    .await;
                warn!("workflow {} failed", workflow.id);
            }
        }

        Ok(true)
    }

    /// Run a single workflow end to end.
    async fn run_workflow(&self, workflow: &WorkflowExecution) -> Result<TaskVerdict> {
        let role = match self.roles.get(&workflow.workflow_type) {
            Some(role) => role,
            None => {
                error!("no role configured for '{}'", workflow.workflow_type);
                return Err(Error::Task(format!(
                    "no role configured for '{}'",
                    workflow.workflow_type
                )));
            }
        };

        let (role_cfg, vertical) = role;
        let engine = vertical
            .as_ref()
            .map(|v| v.engine)
            .unwrap_or(role_cfg.engine);
        let agent = role_cfg.agent_name(&workflow.workflow_type);
        let _ = vertical; // silence unused warning for now

        let worktree = format!("{}/{}", self.worktree_root.display(), workflow.id);
        let branch = format!("run-{}", workflow.id);

        // Validate paths before touching the filesystem.
        if let Err(e) = self.permissions.is_allowed_worktree(Path::new(&worktree)) {
            error!("worktree path rejected: {e}");
            return Err(Error::Task(format!("worktree path rejected: {e}")));
        }
        if let Err(e) = self.permissions.is_allowed_branch(&branch) {
            error!("branch name rejected: {e}");
            return Err(Error::Task(format!("branch name rejected: {e}")));
        }

        // Create the worktree through Herdr (socket API call).
        let herdr = self.herdr.clone();
        let worktree_clone = worktree.clone();
        let branch_clone = branch.clone();
        let label = workflow.id.to_string();
        let cwd = self.worktree_root.to_string_lossy().to_string();
        let create_result = herdr
            .worktree_create(&worktree_clone, &branch_clone, &label, Some(&cwd))
            .await;
        let create_result = match create_result {
            Ok(result) => result,
            Err(e) => {
                error!("failed to create worktree: {e}");
                return Err(Error::Task(format!("failed to create worktree: {e}")));
            }
        };

        let pane_id = match create_result.pane_id() {
            Some(id) => id.to_string(),
            None => {
                error!("worktree created without a root pane");
                return Err(Error::Task(
                    "worktree created without a root pane".to_string(),
                ));
            }
        };
        info!(
            "worktree {} created on branch {}, pane {}",
            worktree, branch, pane_id
        );

        // Build the agent prompt and start the agent (socket API call).
        let _prompt = self.build_prompt(workflow, role_cfg);
        let engine_args = self.engine_args(role_cfg);
        let agent_name = agent.to_string();
        let engine_str = engine.to_string();
        let pane_id_for_start = pane_id.clone();
        let started = match herdr
            .agent_start(&agent_name, &engine_str, &pane_id_for_start, &engine_args)
            .await
        {
            Ok(result) => result,
            Err(e) => {
                error!("failed to start agent: {e}");
                return Err(Error::Task(format!("failed to start agent: {e}")));
            }
        };

        let _ = started;
        info!(
            "agent {agent} started in pane {pane_id} for workflow {}",
            workflow.id
        );

        // Watch the pane until the agent finishes or times out.
        let verdict = self.watch_pane(&pane_id, workflow.timeout_seconds).await;

        // Always clean up: close the pane and remove the worktree.
        let pane_id_for_close = pane_id.clone();
        let _ = self.herdr.pane_close(&pane_id_for_close).await;
        let _ = self.remove_worktree(Path::new(&worktree)).await;

        Ok(verdict)
    }

    /// Watch a pane's output until the agent finishes or the timeout fires.
    async fn watch_pane(&self, pane_id: &str, timeout_secs: u64) -> TaskVerdict {
        let timeout = Duration::from_secs(timeout_secs.max(self.default_timeout.as_secs()));
        let deadline = std::time::Instant::now() + timeout;

        loop {
            let remaining = deadline.saturating_duration_since(std::time::Instant::now());
            if remaining.is_zero() {
                return TaskVerdict::Failed;
            }

            // Poll the pane every second.
            tokio::time::sleep(Duration::from_secs(1)).await;

            // Check agent status directly.
            let pane_id = pane_id.to_string();
            match self.herdr.pane_get(&pane_id).await {
                Ok(pane) => {
                    if let Some(status) = pane.agent_status() {
                        match status {
                            "done" | "completed" => return TaskVerdict::Ok,
                            "failed" | "error" => return TaskVerdict::Failed,
                            _ => {}
                        }
                    }
                }
                Err(e) => {
                    warn!("failed to get pane {pane_id}: {e}");
                }
            }

            if std::time::Instant::now() >= deadline {
                return TaskVerdict::Failed;
            }
        }
    }

    /// Build the agent prompt from the workflow and role configuration.
    fn build_prompt(&self, workflow: &WorkflowExecution, role_cfg: &RoleConfig) -> String {
        let mut prompt = String::new();
        prompt.push_str("You are a Kepler agent running in a git worktree.\n");
        prompt.push_str(&format!("Workflow: {}\n", workflow.id));
        prompt.push_str(&format!("Type: {}\n", workflow.workflow_type));
        if let Some(file) = &role_cfg.role_file {
            if let Ok(contents) = std::fs::read_to_string(file) {
                prompt.push_str("\n--- Role brief ---\n");
                prompt.push_str(&contents);
                prompt.push_str("\n--- End brief ---\n");
            }
        }
        prompt.push_str("\nWork only inside paths allowed for this role.\n");
        prompt
    }

    /// Extra engine arguments: the launch profile's model flag, or the role's own model.
    ///
    /// The session environment of a profile cannot travel through `agent.start` yet: Herdr spawns the
    /// CLI inside a pane it owns, and its socket takes `name`, `kind`, `pane_id` and `args`. Until that
    /// request carries an environment, a profile applies its variables on the runner's own process path
    /// (`AgentCommand`) and its model flag here.
    fn engine_args(&self, role_cfg: &RoleConfig) -> Vec<String> {
        if let Some(profile) = &role_cfg.profile {
            if profile.model.is_some() {
                return profile.args();
            }
        }
        let mut args = Vec::new();
        if let Some(model) = &role_cfg.model {
            args.push("--model".to_string());
            args.push(model.clone());
        }
        args
    }

    /// Remove a worktree via `git worktree remove --force`.
    async fn remove_worktree(&self, worktree: &Path) -> Result<()> {
        let worktree = worktree.to_path_buf();
        let default_timeout = self.default_timeout;
        let inner = tokio::time::timeout(
            default_timeout,
            tokio::task::spawn_blocking(move || -> Result<()> {
                let status = std::process::Command::new("git")
                    .arg("worktree")
                    .arg("remove")
                    .arg("--force")
                    .arg(&worktree)
                    .status()
                    .map_err(|source| Error::Git {
                        command: "worktree remove".to_string(),
                        message: source.to_string(),
                    })?;
                if status.success() {
                    Ok(())
                } else {
                    Err(Error::Git {
                        command: "worktree remove".to_string(),
                        message: format!("exit {:?}", status.code()),
                    })
                }
            }),
        )
        .await
        .map_err(|_| Error::Git {
            command: "worktree remove".to_string(),
            message: "timed out".to_string(),
        })?
        .map_err(|e| Error::Git {
            command: "worktree remove".to_string(),
            message: e.to_string(),
        })?;
        inner
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn engine_args_includes_model() {
        let role = RoleConfig {
            model: Some("nemotron".into()),
            ..Default::default()
        };
        // Build a Runner without a live client; only engine_args is exercised.
        let runner = Runner {
            client: ControlPlaneClient::new("http://127.0.0.1:1", None, Duration::from_secs(5))
                .unwrap(),
            permissions: Permissions::default(),
            worktree_root: PathBuf::from(".agents/worktrees"),
            worker: "test".into(),
            default_timeout: Duration::from_secs(900),
            roles: HashMap::new(),
            herdr: Herdr::new().unwrap(),
        };
        let args = runner.engine_args(&role);
        assert_eq!(args, vec!["--model".to_string(), "nemotron".into()]);
    }

    #[test]
    fn engine_args_empty_without_model() {
        let role = RoleConfig::default();
        let runner = Runner {
            client: ControlPlaneClient::new("http://127.0.0.1:1", None, Duration::from_secs(5))
                .unwrap(),
            permissions: Permissions::default(),
            worktree_root: PathBuf::from(".agents/worktrees"),
            worker: "test".into(),
            default_timeout: Duration::from_secs(900),
            roles: HashMap::new(),
            herdr: Herdr::new().unwrap(),
        };
        let args = runner.engine_args(&role);
        assert!(args.is_empty());
    }
}
