use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct WorkflowExecution {
    pub id: Uuid,
    pub run_id: Uuid,
    pub task_id: Option<Uuid>,
    pub workflow_type: String,
    pub status: String,
    pub attempt: u32,
    pub max_attempts: u32,
    pub timeout_seconds: u64,
    pub next_run_at: Option<DateTime<Utc>>,
    pub approval_required: bool,
    /// Why the owner's approval is needed. Required when `approval_required` is true.
    pub approval_reason: Option<String>,
    pub approved_by: Option<String>,
    pub last_error: Option<String>,
    pub idempotency_key: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// An approval without a stated reason, or a reason without an approval, is a shape error: the
/// owner console must always be able to say why a decision is needed.
pub fn approval_reason_is_valid(approval_required: bool, reason: Option<&str>) -> bool {
    match (approval_required, reason.map(str::trim)) {
        (true, Some(reason)) => !reason.is_empty(),
        (true, None) => false,
        (false, reason) => reason.is_none_or(str::is_empty),
    }
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateWorkflowPayload {
    pub run_id: Uuid,
    pub task_id: Option<Uuid>,
    pub workflow_type: String,
    #[serde(default = "default_max_attempts")]
    pub max_attempts: u32,
    #[serde(default = "default_timeout_seconds")]
    pub timeout_seconds: u64,
    #[serde(default)]
    pub approval_required: bool,
    /// Why this workflow waits for the owner. Required with `approval_required`.
    pub approval_reason: Option<String>,
    pub idempotency_key: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CompleteWorkflowPayload {
    pub result_summary: String,
    pub attempt: u32,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct FailWorkflowPayload {
    pub error: String,
    pub attempt: u32,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ApproveWorkflowPayload {
    pub approved_by: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ClaimWorkflowPayload {
    pub worker: String,
}

fn default_max_attempts() -> u32 {
    3
}

fn default_timeout_seconds() -> u64 {
    900
}

#[cfg(test)]
mod approval_tests {
    use super::approval_reason_is_valid;

    #[test]
    fn an_approval_needs_a_stated_reason() {
        assert!(!approval_reason_is_valid(true, None));
        assert!(!approval_reason_is_valid(true, Some("   ")));
        assert!(approval_reason_is_valid(
            true,
            Some("a paid worker is about to run")
        ));
        assert!(approval_reason_is_valid(false, None));
        assert!(!approval_reason_is_valid(false, Some("why?")));
    }
}
