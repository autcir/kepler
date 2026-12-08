use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    Json,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::{
    api::auth::require_auth,
    domain::{CreateProjectRequest, Project},
    error::ApiError,
    state::AppState,
};

#[derive(Debug, Serialize, ToSchema)]
pub struct ProjectListResponse {
    pub items: Vec<Project>,
}

#[utoipa::path(
    get,
    path = "/api/v1/projects",
    tag = "projects",
    responses(
        (status = 200, description = "Projects retrieved", body = ProjectListResponse),
        (status = 401, description = "Unauthorized", body = ApiError)
    )
)]
pub async fn list_projects(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<ProjectListResponse>, ApiError> {
    let context = require_auth(&state, &headers).await?;
    let projects = state
        .list_projects(context.organization.id)
        .await
        .map_err(ApiError::internal)?;

    Ok(Json(ProjectListResponse { items: projects }))
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateProjectPayload {
    pub name: String,
}

#[utoipa::path(
    post,
    path = "/api/v1/projects",
    tag = "projects",
    request_body = CreateProjectPayload,
    responses(
        (status = 201, description = "Project created", body = Project),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Validation error", body = ApiError)
    )
)]
pub async fn create_project(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateProjectPayload>,
) -> Result<(StatusCode, Json<Project>), ApiError> {
    let context = require_auth(&state, &headers).await?;

    if !context.role.can_create_project() {
        return Err(ApiError::forbidden("Viewer cannot create projects"));
    }

    let name = payload.name.trim().to_string();

    if name.is_empty() {
        return Err(ApiError::validation("Project name cannot be empty"));
    }

    let request = CreateProjectRequest { name };
    let project = state
        .create_project(request, context.organization.id)
        .await
        .map_err(ApiError::internal)?;

    Ok((StatusCode::CREATED, Json(project)))
}
