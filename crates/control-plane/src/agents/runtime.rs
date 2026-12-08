use std::collections::BTreeMap;

use serde::Serialize;
use utoipa::ToSchema;

use super::models::{AgentRegistration, CLAUDE_CODE_RUNTIME, CODEX_RUNTIME};

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct Invocation {
    pub program: String,
    pub args: Vec<String>,
    pub env: BTreeMap<String, String>,
    pub working_directory: Option<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum RuntimeError {
    #[error("unsupported agent runtime: {0}")]
    UnsupportedRuntime(String),
    #[error("agent command cannot be empty")]
    EmptyCommand,
    #[error("agent command contains an invalid character")]
    InvalidCommand,
    #[error("agent argument contains an invalid character")]
    InvalidArgument,
    #[error("agent prompt cannot be empty")]
    EmptyPrompt,
    #[error("agent runtime mismatch: expected {expected}, found {found}")]
    RuntimeMismatch {
        expected: &'static str,
        found: String,
    },
}

pub trait AgentRuntime: Send + Sync {
    fn id(&self) -> &'static str;

    fn validate(&self, registration: &AgentRegistration) -> Result<(), RuntimeError>;

    fn build_invocation(
        &self,
        registration: &AgentRegistration,
        prompt: &str,
    ) -> Result<Invocation, RuntimeError>;
}

pub struct ClaudeCodeRuntime;

pub struct CodexRuntime;

pub fn runtime_for(runtime: &str) -> Result<Box<dyn AgentRuntime>, RuntimeError> {
    match runtime {
        CLAUDE_CODE_RUNTIME => Ok(Box::new(ClaudeCodeRuntime)),
        CODEX_RUNTIME => Ok(Box::new(CodexRuntime)),
        other => Err(RuntimeError::UnsupportedRuntime(other.to_string())),
    }
}

fn validate_common(registration: &AgentRegistration, prompt: &str) -> Result<(), RuntimeError> {
    if registration.command.trim().is_empty() {
        return Err(RuntimeError::EmptyCommand);
    }

    if registration.command.contains('\0') {
        return Err(RuntimeError::InvalidCommand);
    }

    if registration
        .args
        .iter()
        .any(|argument| argument.contains('\0'))
    {
        return Err(RuntimeError::InvalidArgument);
    }

    if prompt.trim().is_empty() {
        return Err(RuntimeError::EmptyPrompt);
    }

    Ok(())
}

impl AgentRuntime for ClaudeCodeRuntime {
    fn id(&self) -> &'static str {
        CLAUDE_CODE_RUNTIME
    }

    fn validate(&self, registration: &AgentRegistration) -> Result<(), RuntimeError> {
        if registration.runtime != self.id() {
            return Err(RuntimeError::RuntimeMismatch {
                expected: self.id(),
                found: registration.runtime.clone(),
            });
        }

        validate_common(registration, "prompt")
    }

    fn build_invocation(
        &self,
        registration: &AgentRegistration,
        prompt: &str,
    ) -> Result<Invocation, RuntimeError> {
        self.validate(registration)?;

        let mut args = registration.args.clone();
        args.push("-p".into());
        args.push(prompt.into());
        args.push("--permission-mode".into());
        args.push("default".into());

        if !registration.allowed_tools.is_empty() {
            args.push("--allowedTools".into());
            args.push(registration.allowed_tools.join(","));
        }

        if !registration.disallowed_tools.is_empty() {
            args.push("--disallowedTools".into());
            args.push(registration.disallowed_tools.join(","));
        }

        if let Some(model) = &registration.model {
            args.push("--model".into());
            args.push(model.clone());
        }

        Ok(Invocation {
            program: registration.command.clone(),
            args,
            env: registration.env.clone(),
            working_directory: None,
        })
    }
}

impl AgentRuntime for CodexRuntime {
    fn id(&self) -> &'static str {
        CODEX_RUNTIME
    }

    fn validate(&self, registration: &AgentRegistration) -> Result<(), RuntimeError> {
        if registration.runtime != self.id() {
            return Err(RuntimeError::RuntimeMismatch {
                expected: self.id(),
                found: registration.runtime.clone(),
            });
        }

        validate_common(registration, "prompt")
    }

    fn build_invocation(
        &self,
        registration: &AgentRegistration,
        prompt: &str,
    ) -> Result<Invocation, RuntimeError> {
        self.validate(registration)?;

        let mut args = registration.args.clone();
        args.push("exec".into());
        args.push("--sandbox".into());
        args.push("workspace-write".into());
        args.push("--json".into());
        args.push(prompt.into());

        if let Some(model) = &registration.model {
            args.push("--model".into());
            args.push(model.clone());
        }

        Ok(Invocation {
            program: registration.command.clone(),
            args,
            env: registration.env.clone(),
            working_directory: None,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    fn registration(runtime: &str, command: &str) -> AgentRegistration {
        AgentRegistration {
            id: Uuid::new_v4(),
            organization_id: Uuid::new_v4(),
            project_id: None,
            name: "backend".into(),
            runtime: runtime.into(),
            command: command.into(),
            args: vec!["--verbose".into()],
            env: BTreeMap::new(),
            allowed_tools: vec!["Read".into(), "Edit".into()],
            disallowed_tools: vec!["WebFetch".into()],
            model: Some("test-model".into()),
            enabled: true,
            created_at: chrono::Utc::now(),
            updated_at: chrono::Utc::now(),
        }
    }

    #[test]
    fn claude_adapter_builds_hardened_invocation() {
        let registration = registration(CLAUDE_CODE_RUNTIME, "claude");
        let invocation = ClaudeCodeRuntime
            .build_invocation(&registration, "Implement the endpoint")
            .unwrap();

        assert_eq!(invocation.program, "claude");
        assert!(invocation.args.contains(&"--permission-mode".into()));
        assert!(invocation.args.contains(&"--allowedTools".into()));
        assert!(invocation.args.contains(&"--disallowedTools".into()));
    }

    #[test]
    fn codex_adapter_builds_sandboxed_invocation() {
        let registration = registration(CODEX_RUNTIME, "codex");
        let invocation = CodexRuntime
            .build_invocation(&registration, "Implement the endpoint")
            .unwrap();

        assert_eq!(invocation.program, "codex");
        assert!(invocation.args.contains(&"--sandbox".into()));
        assert!(invocation.args.contains(&"workspace-write".into()));
    }

    #[test]
    fn rejects_runtime_mismatch() {
        let registration = registration(CODEX_RUNTIME, "codex");

        assert!(matches!(
            ClaudeCodeRuntime.validate(&registration),
            Err(RuntimeError::RuntimeMismatch { .. })
        ));
    }

    #[test]
    fn rejects_empty_command() {
        let registration = registration(CLAUDE_CODE_RUNTIME, "");

        assert!(matches!(
            ClaudeCodeRuntime.validate(&registration),
            Err(RuntimeError::EmptyCommand)
        ));
    }

    #[test]
    fn resolves_supported_runtimes() {
        assert!(runtime_for(CLAUDE_CODE_RUNTIME).is_ok());
        assert!(runtime_for(CODEX_RUNTIME).is_ok());
        assert!(runtime_for("unknown").is_err());
    }
}
