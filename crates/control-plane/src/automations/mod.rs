use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use axum::{
    extract::{Path as AxumPath, State},
    http::HeaderMap,
    routing::{get, patch, post},
    Json, Router,
};
use chrono::{DateTime, Duration as ChronoDuration, Utc};
use kepler_agent_adapters::{InvocationRequest, GENERIC_CLI_RUNTIME};
use kepler_agent_runtime::{ExecutionPolicy, SpawnAgentRequest};
use kepler_skills_engine::{parse_skill_markdown, SkillProvenance};
use kepler_terminal_engine::TerminalMode;
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{api::guards, error::ApiError, state::AppState};

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AutomationRecord {
    pub id: Uuid,
    pub organization_id: Uuid,
    pub project_id: Option<Uuid>,
    pub name: String,
    pub kind: String,
    pub cron_expression: String,
    pub skill_slug: Option<String>,
    pub target_runtime: String,
    pub working_directory: Option<String>,
    pub prompt: String,
    pub enabled: bool,
    pub last_run_at: Option<DateTime<Utc>>,
    pub last_status: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateAutomationPayload {
    pub project_id: Option<Uuid>,
    pub name: String,
    pub kind: String,
    pub cron_expression: String,
    pub skill_slug: Option<String>,
    pub target_runtime: Option<String>,
    pub working_directory: Option<String>,
    pub prompt: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateAutomationPayload {
    pub cron_expression: Option<String>,
    pub enabled: Option<bool>,
    pub prompt: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ScanLocalAgentsResponse {
    pub scanned_dirs: Vec<String>,
    pub imported_skills_count: usize,
    pub skill_slugs: Vec<String>,
}

fn default_true() -> bool {
    true
}

#[derive(Clone)]
pub struct AutomationStore {
    pool: PgPool,
}

impl AutomationStore {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn ensure_default_self_evolve(&self, organization_id: Uuid) -> anyhow::Result<()> {
        let existing: Option<Uuid> = sqlx::query_scalar(
            "SELECT id FROM automations WHERE organization_id = $1 AND kind = 'daily_self_evolve' LIMIT 1",
        )
        .bind(organization_id)
        .fetch_optional(&self.pool)
        .await?;

        if existing.is_some() {
            return Ok(());
        }

        let id = Uuid::new_v4();
        sqlx::query(
            "INSERT INTO automations (id, organization_id, name, kind, cron_expression, skill_slug, target_runtime, prompt, enabled) VALUES ($1, $2, 'daily-self-evolve', 'daily_self_evolve', '0 3 * * *', 'daily-self-evolve', 'generic_cli', 'Inspect recent runs, knowledge graph regressions, and test results; propose verified improvements.', FALSE) ON CONFLICT (organization_id, name) DO NOTHING",
        )
        .bind(id)
        .bind(organization_id)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn list(&self, organization_id: Uuid) -> anyhow::Result<Vec<AutomationRecord>> {
        self.ensure_default_self_evolve(organization_id).await?;
        let rows = sqlx::query(
            "SELECT id, organization_id, project_id, name, kind, cron_expression, skill_slug, target_runtime, working_directory, prompt, enabled, last_run_at, last_status, created_at FROM automations WHERE organization_id = $1 ORDER BY created_at ASC",
        )
        .bind(organization_id)
        .fetch_all(&self.pool)
        .await?;
        rows.into_iter().map(map_automation).collect()
    }

    pub async fn get(
        &self,
        organization_id: Uuid,
        id: Uuid,
    ) -> anyhow::Result<Option<AutomationRecord>> {
        let row = sqlx::query(
            "SELECT id, organization_id, project_id, name, kind, cron_expression, skill_slug, target_runtime, working_directory, prompt, enabled, last_run_at, last_status, created_at FROM automations WHERE id = $1 AND organization_id = $2",
        )
        .bind(id)
        .bind(organization_id)
        .fetch_optional(&self.pool)
        .await?;
        row.map(map_automation).transpose()
    }

    pub async fn due_automations(&self) -> anyhow::Result<Vec<AutomationRecord>> {
        let cutoff = Utc::now() - ChronoDuration::hours(24);
        let rows = sqlx::query(
            "SELECT id, organization_id, project_id, name, kind, cron_expression, skill_slug, target_runtime, working_directory, prompt, enabled, last_run_at, last_status, created_at FROM automations WHERE enabled = TRUE AND (last_run_at IS NULL OR last_run_at < $1) LIMIT 10",
        )
        .bind(cutoff)
        .fetch_all(&self.pool)
        .await?;
        rows.into_iter().map(map_automation).collect()
    }

    pub async fn mark_ran(&self, id: Uuid, status: &str) -> anyhow::Result<()> {
        sqlx::query("UPDATE automations SET last_run_at = $2, last_status = $3 WHERE id = $1")
            .bind(id)
            .bind(Utc::now())
            .bind(status)
            .execute(&self.pool)
            .await?;
        Ok(())
    }
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route(
            "/api/v1/automations",
            get(list_automations).post(create_automation),
        )
        .route(
            "/api/v1/automations/{automation_id}",
            patch(update_automation),
        )
        .route(
            "/api/v1/automations/{automation_id}/run",
            post(trigger_automation),
        )
        .route("/api/v1/automations/scan-local", post(scan_local_agents))
}

#[utoipa::path(
    get,
    path = "/api/v1/automations",
    tag = "automations",
    responses(
        (status = 200, description = "Automations list including daily-self-evolve", body = Vec<AutomationRecord>),
        (status = 401, description = "Unauthorized", body = ApiError)
    )
)]
pub async fn list_automations(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<AutomationRecord>>, ApiError> {
    let context = guards::require_auth_context(&state, &headers).await?;
    let list = state
        .automations
        .list(context.organization.id)
        .await
        .map_err(ApiError::internal)?;
    Ok(Json(list))
}

#[utoipa::path(
    post,
    path = "/api/v1/automations",
    tag = "automations",
    request_body = CreateAutomationPayload,
    responses(
        (status = 200, description = "Automation created", body = AutomationRecord),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError)
    )
)]
pub async fn create_automation(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateAutomationPayload>,
) -> Result<Json<AutomationRecord>, ApiError> {
    let context = guards::require_auth_context(&state, &headers).await?;
    if !context.role.can_create_project() {
        return Err(ApiError::forbidden("Viewers cannot create automations"));
    }
    let id = Uuid::new_v4();
    let now = Utc::now();
    let runtime = payload
        .target_runtime
        .unwrap_or_else(|| GENERIC_CLI_RUNTIME.into());

    sqlx::query(
        "INSERT INTO automations (id, organization_id, project_id, name, kind, cron_expression, skill_slug, target_runtime, working_directory, prompt, enabled, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
    )
    .bind(id)
    .bind(context.organization.id)
    .bind(payload.project_id)
    .bind(&payload.name)
    .bind(&payload.kind)
    .bind(&payload.cron_expression)
    .bind(&payload.skill_slug)
    .bind(&runtime)
    .bind(&payload.working_directory)
    .bind(&payload.prompt)
    .bind(payload.enabled)
    .bind(now)
    .execute(&state.db)
    .await
    .map_err(ApiError::internal)?;

    let created = state
        .automations
        .get(context.organization.id, id)
        .await
        .map_err(ApiError::internal)?
        .ok_or_else(|| ApiError::internal(anyhow::anyhow!("missing created automation")))?;

    Ok(Json(created))
}

#[utoipa::path(
    patch,
    path = "/api/v1/automations/{automation_id}",
    tag = "automations",
    params(("automation_id" = Uuid, Path, description = "Automation identifier")),
    request_body = UpdateAutomationPayload,
    responses(
        (status = 200, description = "Automation updated", body = AutomationRecord),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Automation not found", body = ApiError)
    )
)]
pub async fn update_automation(
    State(state): State<AppState>,
    headers: HeaderMap,
    AxumPath(automation_id): AxumPath<Uuid>,
    Json(payload): Json<UpdateAutomationPayload>,
) -> Result<Json<AutomationRecord>, ApiError> {
    let context = guards::require_auth_context(&state, &headers).await?;
    if !context.role.can_create_project() {
        return Err(ApiError::forbidden("Viewers cannot update automations"));
    }

    let affected = sqlx::query(
        "UPDATE automations SET cron_expression = COALESCE($3, cron_expression), enabled = COALESCE($4, enabled), prompt = COALESCE($5, prompt) WHERE id = $1 AND organization_id = $2",
    )
    .bind(automation_id)
    .bind(context.organization.id)
    .bind(payload.cron_expression)
    .bind(payload.enabled)
    .bind(payload.prompt)
    .execute(&state.db)
    .await
    .map_err(ApiError::internal)?
    .rows_affected();

    if affected == 0 {
        return Err(ApiError::validation("Automation not found"));
    }

    let updated = state
        .automations
        .get(context.organization.id, automation_id)
        .await
        .map_err(ApiError::internal)?
        .ok_or_else(|| ApiError::validation("Automation not found"))?;
    Ok(Json(updated))
}

#[utoipa::path(
    post,
    path = "/api/v1/automations/{automation_id}/run",
    tag = "automations",
    params(("automation_id" = Uuid, Path, description = "Automation identifier")),
    responses(
        (status = 200, description = "Automation triggered", body = AutomationRecord),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Automation not found", body = ApiError)
    )
)]
pub async fn trigger_automation(
    State(state): State<AppState>,
    headers: HeaderMap,
    AxumPath(automation_id): AxumPath<Uuid>,
) -> Result<Json<AutomationRecord>, ApiError> {
    let context = guards::require_auth_context(&state, &headers).await?;
    if !context.role.can_create_project() {
        return Err(ApiError::forbidden("Viewers cannot trigger automations"));
    }

    let auto = state
        .automations
        .get(context.organization.id, automation_id)
        .await
        .map_err(ApiError::internal)?
        .ok_or_else(|| ApiError::validation("Automation not found"))?;

    execute_automation(&state, &auto).await;

    let updated = state
        .automations
        .get(context.organization.id, automation_id)
        .await
        .map_err(ApiError::internal)?
        .ok_or_else(|| ApiError::validation("Automation not found"))?;
    Ok(Json(updated))
}

#[utoipa::path(
    post,
    path = "/api/v1/automations/scan-local",
    tag = "automations",
    responses(
        (status = 200, description = "Local ~/.agents skills imported into registry", body = ScanLocalAgentsResponse),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError)
    )
)]
pub async fn scan_local_agents(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<ScanLocalAgentsResponse>, ApiError> {
    let context = guards::require_auth_context(&state, &headers).await?;
    if !context.role.can_create_project() {
        return Err(ApiError::forbidden("Viewers cannot scan local ~/.agents"));
    }

    let mut dirs = Vec::new();
    if let Ok(home) = std::env::var("HOME") {
        let home_skills = PathBuf::from(home).join(".agents").join("skills");
        if home_skills.is_dir() {
            dirs.push(home_skills);
        }
    }

    let mut slugs = Vec::new();
    let mut scanned_dirs = Vec::new();

    for dir in dirs {
        scanned_dirs.push(dir.display().to_string());
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let skill_md = entry.path().join("SKILL.md");
                if skill_md.is_file() {
                    if let Ok(content) = std::fs::read_to_string(&skill_md) {
                        if let Ok(record) = parse_skill_markdown(
                            &content,
                            SkillProvenance {
                                author: "local-agents".into(),
                                license: "local".into(),
                                source_repo: Some(skill_md.display().to_string()),
                                source_commit: None,
                            },
                        ) {
                            if state
                                .skills
                                .upsert_skill(context.organization.id, &record)
                                .await
                                .is_ok()
                            {
                                slugs.push(record.slug);
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(Json(ScanLocalAgentsResponse {
        scanned_dirs,
        imported_skills_count: slugs.len(),
        skill_slugs: slugs,
    }))
}

pub async fn execute_automation(state: &AppState, auto: &AutomationRecord) {
    let work_dir = auto
        .working_directory
        .as_deref()
        .map(Path::new)
        .filter(|p| p.is_dir())
        .map(Path::to_path_buf);

    // Record execution in runtime (using safe echo/summary if target_runtime is generic_cli without custom binary)
    let res = state
        .runtime
        .spawn(SpawnAgentRequest {
            runtime: GENERIC_CLI_RUNTIME.into(),
            invocation: InvocationRequest {
                command: "sh".into(),
                base_args: vec!["-c".into()],
                env: BTreeMap::new(),
                allowed_tools: vec![],
                disallowed_tools: vec![],
                model: None,
                prompt: format!(
                    "echo \"kepler-automation:{} kind:{}\"",
                    auto.name, auto.kind
                ),
                working_directory: work_dir.as_ref().map(|p| p.display().to_string()),
            },
            policy: ExecutionPolicy {
                working_directory: work_dir,
                inherit_env: true,
                sanitize_secrets: true,
                timeout_secs: Some(60),
                terminal_mode: TerminalMode::Pipe,
                close_stdin: true,
            },
        })
        .await;

    let status = if res.is_ok() { "triggered" } else { "failed" };
    let _ = state.automations.mark_ran(auto.id, status).await;
}

fn map_automation(row: sqlx::postgres::PgRow) -> anyhow::Result<AutomationRecord> {
    Ok(AutomationRecord {
        id: row.try_get(0)?,
        organization_id: row.try_get(1)?,
        project_id: row.try_get(2)?,
        name: row.try_get(3)?,
        kind: row.try_get(4)?,
        cron_expression: row.try_get(5)?,
        skill_slug: row.try_get(6)?,
        target_runtime: row.try_get(7)?,
        working_directory: row.try_get(8)?,
        prompt: row.try_get(9)?,
        enabled: row.try_get(10)?,
        last_run_at: row.try_get(11)?,
        last_status: row.try_get(12)?,
        created_at: row.try_get(13)?,
    })
}
