use axum::{
    extract::{Path, Query, State},
    http::HeaderMap,
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

use super::models::{
    AgentRegistration, CreateAgentPayload, InvocationPreview, InvokeAgentPayload,
    UpdateAgentPayload,
};
use super::runtime::runtime_for;
use crate::api::guards;
use crate::error::ApiError;
use crate::state::AppState;

#[derive(Debug, Deserialize, IntoParams, ToSchema)]
pub struct ListAgentsParams {
    pub project_id: Option<Uuid>,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/agents", get(list_agents).post(create_agent))
        .route(
            "/api/v1/agents/{agent_id}",
            get(get_agent).patch(update_agent).delete(delete_agent),
        )
        .route(
            "/api/v1/agents/{agent_id}/preview",
            post(preview_invocation),
        )
}

#[utoipa::path(
    get,
    path = "/api/v1/agents",
    tag = "agents",
    params(ListAgentsParams),
    responses(
        (status = 200, description = "Agents retrieved", body = Vec<AgentRegistration>),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError)
    )
)]
pub async fn list_agents(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(params): Query<ListAgentsParams>,
) -> Result<Json<Vec<AgentRegistration>>, ApiError> {
    let context = guards::require_auth_context(&state, &headers).await?;

    if let Some(project_id) = params.project_id {
        guards::ensure_project_access(&state, &headers, project_id).await?;
    }

    let agents = state
        .agents
        .list(context.organization.id, params.project_id)
        .await
        .map_err(ApiError::internal)?;

    Ok(Json(agents))
}

#[utoipa::path(
    post,
    path = "/api/v1/agents",
    tag = "agents",
    request_body = CreateAgentPayload,
    responses(
        (status = 200, description = "Agent registered", body = AgentRegistration),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Validation error", body = ApiError)
    )
)]
pub async fn create_agent(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreateAgentPayload>,
) -> Result<Json<AgentRegistration>, ApiError> {
    let context = if let Some(project_id) = payload.project_id {
        guards::ensure_project_access(&state, &headers, project_id).await?
    } else {
        guards::require_auth_context(&state, &headers).await?
    };

    if payload.name.trim().is_empty() {
        return Err(ApiError::validation("Agent name cannot be empty"));
    }

    let runtime =
        runtime_for(&payload.runtime).map_err(|error| ApiError::validation(error.to_string()))?;

    let candidate = AgentRegistration {
        id: Uuid::new_v4(),
        organization_id: context.organization.id,
        project_id: payload.project_id,
        name: payload.name,
        runtime: payload.runtime,
        command: payload.command,
        args: payload.args,
        env: payload.env,
        allowed_tools: payload.allowed_tools,
        disallowed_tools: payload.disallowed_tools,
        model: payload.model,
        enabled: payload.enabled,
        created_at: chrono::Utc::now(),
        updated_at: chrono::Utc::now(),
    };

    runtime
        .validate(&candidate)
        .map_err(|error| ApiError::validation(error.to_string()))?;

    let agent = state
        .agents
        .create(
            candidate.organization_id,
            candidate.project_id,
            candidate.name,
            candidate.runtime,
            candidate.command,
            candidate.args,
            candidate.env,
            candidate.allowed_tools,
            candidate.disallowed_tools,
            candidate.model,
            candidate.enabled,
        )
        .await
        .map_err(ApiError::internal)?;

    Ok(Json(agent))
}

#[utoipa::path(
    get,
    path = "/api/v1/agents/{agent_id}",
    tag = "agents",
    params(("agent_id" = Uuid, Path, description = "Agent identifier")),
    responses(
        (status = 200, description = "Agent retrieved", body = AgentRegistration),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Agent not found", body = ApiError)
    )
)]
pub async fn get_agent(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(agent_id): Path<Uuid>,
) -> Result<Json<AgentRegistration>, ApiError> {
    guards::ensure_agent_access(&state, &headers, agent_id).await?;

    state
        .agents
        .get(agent_id)
        .await
        .map_err(ApiError::internal)?
        .map(Json)
        .ok_or_else(|| ApiError::validation("Agent not found"))
}

#[utoipa::path(
    patch,
    path = "/api/v1/agents/{agent_id}",
    tag = "agents",
    params(("agent_id" = Uuid, Path, description = "Agent identifier")),
    request_body = UpdateAgentPayload,
    responses(
        (status = 200, description = "Agent updated", body = AgentRegistration),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Agent not found", body = ApiError)
    )
)]
pub async fn update_agent(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(agent_id): Path<Uuid>,
    Json(payload): Json<UpdateAgentPayload>,
) -> Result<Json<AgentRegistration>, ApiError> {
    guards::ensure_agent_access(&state, &headers, agent_id).await?;

    let current = state
        .agents
        .get(agent_id)
        .await
        .map_err(ApiError::internal)?
        .ok_or_else(|| ApiError::validation("Agent not found"))?;

    let runtime =
        runtime_for(&current.runtime).map_err(|error| ApiError::validation(error.to_string()))?;

    let candidate = AgentRegistration {
        command: payload
            .command
            .clone()
            .unwrap_or_else(|| current.command.clone()),
        args: payload.args.clone().unwrap_or_else(|| current.args.clone()),
        env: payload.env.clone().unwrap_or_else(|| current.env.clone()),
        allowed_tools: payload
            .allowed_tools
            .clone()
            .unwrap_or_else(|| current.allowed_tools.clone()),
        disallowed_tools: payload
            .disallowed_tools
            .clone()
            .unwrap_or_else(|| current.disallowed_tools.clone()),
        model: payload.model.clone().or_else(|| current.model.clone()),
        enabled: payload.enabled.unwrap_or(current.enabled),
        ..current.clone()
    };

    runtime
        .validate(&candidate)
        .map_err(|error| ApiError::validation(error.to_string()))?;

    let agent = state
        .agents
        .update(
            agent_id,
            payload.command,
            payload.args,
            payload.env,
            payload.allowed_tools,
            payload.disallowed_tools,
            payload.model,
            payload.enabled,
        )
        .await
        .map_err(ApiError::internal)?
        .ok_or_else(|| ApiError::validation("Agent not found"))?;

    Ok(Json(agent))
}

#[utoipa::path(
    delete,
    path = "/api/v1/agents/{agent_id}",
    tag = "agents",
    params(("agent_id" = Uuid, Path, description = "Agent identifier")),
    responses(
        (status = 204, description = "Agent deleted"),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Agent not found", body = ApiError)
    )
)]
pub async fn delete_agent(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(agent_id): Path<Uuid>,
) -> Result<axum::http::StatusCode, ApiError> {
    guards::ensure_agent_access(&state, &headers, agent_id).await?;

    let deleted = state
        .agents
        .delete(agent_id)
        .await
        .map_err(ApiError::internal)?;

    if deleted {
        Ok(axum::http::StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::validation("Agent not found"))
    }
}

#[utoipa::path(
    post,
    path = "/api/v1/agents/{agent_id}/preview",
    tag = "agents",
    params(("agent_id" = Uuid, Path, description = "Agent identifier")),
    request_body = InvokeAgentPayload,
    responses(
        (status = 200, description = "Invocation preview created", body = InvocationPreview),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Validation error", body = ApiError)
    )
)]
pub async fn preview_invocation(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(agent_id): Path<Uuid>,
    Json(payload): Json<InvokeAgentPayload>,
) -> Result<Json<InvocationPreview>, ApiError> {
    guards::ensure_agent_access(&state, &headers, agent_id).await?;

    let agent = state
        .agents
        .get(agent_id)
        .await
        .map_err(ApiError::internal)?
        .ok_or_else(|| ApiError::validation("Agent not found"))?;

    let runtime =
        runtime_for(&agent.runtime).map_err(|error| ApiError::validation(error.to_string()))?;

    let invocation = runtime
        .build_invocation(&agent, &payload.prompt)
        .map_err(|error| ApiError::validation(error.to_string()))?;

    Ok(Json(InvocationPreview {
        runtime: agent.runtime.clone(),
        agent_name: agent.name.clone(),
        invocation,
    }))
}
