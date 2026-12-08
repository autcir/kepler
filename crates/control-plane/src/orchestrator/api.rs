use axum::{
    extract::{Path, State},
    http::HeaderMap,
    routing::post,
    Json,
};
use uuid::Uuid;

use super::orchestrate_run;
use crate::{api::guards, error::ApiError, state::AppState};

pub fn router() -> axum::Router<AppState> {
    axum::Router::new().route("/api/v1/runs/{run_id}/orchestrate", post(orchestrate))
}

#[utoipa::path(
    post,
    path = "/api/v1/runs/{run_id}/orchestrate",
    tag = "orchestrator",
    params(("run_id" = Uuid, Path, description = "Run identifier")),
    responses(
        (status = 200, description = "Run orchestrated", body = super::OrchestrationResult),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Run not found", body = ApiError)
    )
)]
pub async fn orchestrate(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(run_id): Path<Uuid>,
) -> Result<Json<super::OrchestrationResult>, ApiError> {
    guards::ensure_run_access(&state, &headers, run_id).await?;

    let result = orchestrate_run(&state.swarm, &state.workflows, run_id)
        .await
        .map_err(ApiError::internal)?;

    Ok(Json(result))
}
