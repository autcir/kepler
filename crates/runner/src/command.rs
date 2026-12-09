//! Builds the command that runs an agent inside a worktree.

use std::process::Command;

use crate::config::{Engine, RoleConfig};

/// A command ready to be executed in a worktree.
#[derive(Debug)]
pub struct AgentCommand {
    pub command: Command,
    /// Human-readable title shown in the invocation.
    pub title: String,
}

impl AgentCommand {
    /// Build the invocation for an engine, agent and prompt.
    pub fn build(
        engine: Engine,
        agent: &str,
        title: &str,
        prompt: &str,
        role: &RoleConfig,
    ) -> Self {
        let mut cmd = Command::new(engine.as_str());
        match engine {
            Engine::Opencode => {
                cmd.arg("--agent").arg(agent);
                cmd.arg("--auto").arg("--title").arg(title);
                cmd.arg(prompt);
            }
            Engine::Claude => {
                // `--dangerously-skip-permissions` is intentionally never set.
                cmd.arg("--agent").arg(agent);
                cmd.arg(prompt);
            }
            Engine::Codex => {
                cmd.arg("--agent").arg(agent);
                cmd.arg(prompt);
            }
        }
        if let Some(model) = &role.model {
            cmd.arg("--model").arg(model);
        }
        Self {
            command: cmd,
            title: title.to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::RoleConfig;

    #[test]
    fn opencode_command_uses_auto() {
        let role = RoleConfig::default();
        let cmd = AgentCommand::build(Engine::Opencode, "qa", "t", "hello", &role);
        let args: Vec<String> = cmd
            .command
            .get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();
        assert!(args.contains(&"--agent".into()));
        assert!(args.contains(&"qa".into()));
        assert!(args.contains(&"--auto".into()));
        assert!(args.contains(&"--title".into()));
        assert!(args.contains(&"t".into()));
        assert!(args.contains(&"hello".into()));
    }

    #[test]
    fn claude_never_skips_permissions() {
        let role = RoleConfig::default();
        let cmd = AgentCommand::build(Engine::Claude, "qa", "t", "hello", &role);
        let args: Vec<String> = cmd
            .command
            .get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();
        assert!(!args
            .iter()
            .any(|a| a.contains("dangerously-skip-permissions")));
    }

    #[test]
    fn model_is_passed_when_configured() {
        let role = RoleConfig {
            model: Some("nemotron".into()),
            ..Default::default()
        };
        let cmd = AgentCommand::build(Engine::Opencode, "qa", "t", "hello", &role);
        let args: Vec<String> = cmd
            .command
            .get_args()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();
        assert!(args.contains(&"--model".into()));
        assert!(args.contains(&"nemotron".into()));
    }
}
