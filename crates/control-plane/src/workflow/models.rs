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
    pub approved_by: Option<String>,
    pub last_error: Option<String>,
    pub idempotency_key: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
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
