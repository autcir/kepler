use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Decision {
    pub id: Uuid,
    pub project_id: Uuid,
    pub title: String,
    pub status: String,
    pub context: String,
    pub decision: String,
    pub consequences: String,
    pub alternatives: String,
    pub created_by: String,
    pub version: u32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Lesson {
    pub id: Uuid,
    pub project_id: Uuid,
    pub statement: String,
    pub evidence: String,
    pub root_cause: String,
    pub remediation: String,
    pub regression_test: Option<String>,
    pub status: String,
    pub version: u32,
    pub reviewer: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct BrainSearchResult {
    pub decisions: Vec<Decision>,
    pub lessons: Vec<Lesson>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateDecisionPayload {
    pub title: String,
    pub context: String,
    pub decision: String,
    pub consequences: String,
    #[serde(default)]
    pub alternatives: String,
    pub created_by: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateDecisionPayload {
    pub status: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateLessonPayload {
    pub statement: String,
    pub evidence: String,
    pub root_cause: String,
    pub remediation: String,
    pub regression_test: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateLessonPayload {
    pub status: String,
    pub reviewer: Option<String>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct OrganizationBrainEntry {
    pub id: Uuid,
    pub organization_id: Uuid,
    pub project_id: Option<Uuid>,
    pub kind: String,
    pub title: String,
    pub content: String,
    pub tags: Vec<String>,
    pub status: String,
    pub version: u32,
    pub supersedes_id: Option<Uuid>,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateOrganizationBrainPayload {
    pub project_id: Option<Uuid>,
    pub kind: String,
    pub title: String,
    pub content: String,
    #[serde(default)]
    pub tags: Vec<String>,
    pub status: Option<String>,
    pub supersedes_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateOrganizationBrainPayload {
    pub title: Option<String>,
    pub content: Option<String>,
    pub tags: Option<Vec<String>>,
    pub status: Option<String>,
    pub supersedes_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct OrganizationBrainSearchResult {
    pub entries: Vec<OrganizationBrainEntry>,
    pub decisions: Vec<Decision>,
    pub lessons: Vec<Lesson>,
}

#[derive(Debug, Deserialize, IntoParams, ToSchema)]
pub struct ListBrainParams {
    pub status: Option<String>,
    pub q: Option<String>,
}

#[derive(Debug, Deserialize, IntoParams, ToSchema)]
pub struct OrganizationBrainSearchParams {
    pub q: Option<String>,
    pub kind: Option<String>,
    pub status: Option<String>,
    pub project_id: Option<Uuid>,
}
