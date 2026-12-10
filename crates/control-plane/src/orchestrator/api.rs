use axum::{
    extract::{Path, State},
    http::HeaderMap,
    routing::post,
    Json,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use super::orchestrate_run;
use super::orders::{validate_order, OrderViolation};
use crate::{api::guards, error::ApiError, state::AppState};

pub fn router() -> axum::Router<AppState> {
    axum::Router::new()
        .route("/api/v1/runs/{run_id}/orchestrate", post(orchestrate))
        .route(
            "/api/v1/runs/{run_id}/orders/validate",
            post(validate_orders),
        )
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ValidateOrdersPayload {
    /// The order texts, exactly as the orchestrator wrote them.
    pub orders: Vec<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct OrderVerdict {
    pub index: usize,
    pub goal: String,
    pub files: Vec<String>,
    pub steps: usize,
    pub check: usize,
    pub valid: bool,
    pub violations: Vec<OrderViolation>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ValidateOrdersResponse {
    /// True only when every order can be dispatched.
    pub valid: bool,
    pub orders: Vec<OrderVerdict>,
}

#[utoipa::path(
    post,
    path = "/api/v1/runs/{run_id}/orders/validate",
    tag = "orchestrator",
    params(("run_id" = Uuid, Path, description = "Run identifier")),
    request_body = ValidateOrdersPayload,
    responses(
        (status = 200, description = "Verdict for each order; dispatch only when `valid` is true", body = ValidateOrdersResponse),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 403, description = "Forbidden", body = ApiError),
        (status = 422, description = "Validation error", body = ApiError)
    )
)]
pub async fn validate_orders(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(run_id): Path<Uuid>,
    Json(payload): Json<ValidateOrdersPayload>,
) -> Result<Json<ValidateOrdersResponse>, ApiError> {
    guards::ensure_run_access(&state, &headers, run_id).await?;

    if payload.orders.is_empty() {
        return Err(ApiError::validation("Send at least one order to validate."));
    }

    let mut verdicts = Vec::with_capacity(payload.orders.len());
    for (index, text) in payload.orders.iter().enumerate() {
        match validate_order(text) {
            Ok(order) => verdicts.push(OrderVerdict {
                index,
                goal: order.goal,
                files: order.files,
                steps: order.steps.len(),
                check: order.check.len(),
                valid: true,
                violations: Vec::new(),
            }),
            Err(violations) => {
                let goal = super::orders::parse_order(text)
                    .map(|order| order.goal)
                    .unwrap_or_default();
                verdicts.push(OrderVerdict {
                    index,
                    goal,
                    files: Vec::new(),
                    steps: 0,
                    check: 0,
                    valid: false,
                    violations,
                });
            }
        }
    }

    let valid = verdicts.iter().all(|verdict| verdict.valid);
    Ok(Json(ValidateOrdersResponse {
        valid,
        orders: verdicts,
    }))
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
