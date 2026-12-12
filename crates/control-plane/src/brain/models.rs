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
    /// `manual` for a person, `review` for the recorder of a failed cold review.
    pub source: String,
    /// The normalized rule a reviewer failure states; empty for a manual lesson.
    pub rule: String,
    /// The file the rule is about; empty for a manual lesson or a review-level failure.
    pub file_path: String,
    /// How many times the same `(file_path, rule)` has failed since the lesson was opened.
    pub occurrences: i32,
    pub last_seen_at: Option<DateTime<Utc>>,
    /// When a person verified the lesson. The effect metric splits on this instant.
    pub approved_at: Option<DateTime<Utc>>,
    /// The counter frozen at approval, so the split survives later recurrences.
    pub occurrences_at_approval: i32,
}

/// Whether a lesson holds: the same rule, per review, before and after a person approved it.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LessonEffect {
    pub lesson_id: Uuid,
    pub project_id: Uuid,
    pub rule: String,
    pub file_path: String,
    pub status: String,
    pub approved_at: Option<DateTime<Utc>>,
    pub occurrences: i32,
    pub occurrences_before_approval: i32,
    pub occurrences_after_approval: i32,
    pub reviews_before_approval: i64,
    pub reviews_after_approval: i64,
    /// `None` when no review has been recorded in the window, which is not the same as zero.
    pub failures_per_review_before: Option<f64>,
    pub failures_per_review_after: Option<f64>,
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
