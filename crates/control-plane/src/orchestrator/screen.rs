//! What an agent of Kepler does, as the owner sees it: its output while it works, and the same page afterwards.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use axum::{
    extract::{Path, State},
    http::HeaderMap,
    routing::get,
    Json, Router,
};
use chrono::{DateTime, Utc};
use kepler_agent_runtime::AgentSessionStatus;
use serde::Serialize;
use serde_json::Value;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{api::guards, error::ApiError, state::AppState};

/// Characters of one screen: its end, which is where the agent is now.
const SHOWN: usize = 24_000;
/// Attempts, checks and reviews shown for one task.
const STEPS: i64 = 8;

/// Which session worked last on each task, since this server started.
#[derive(Clone, Debug, Default)]
pub struct Screens(Arc<Mutex<HashMap<Uuid, Uuid>>>);

impl Screens {
    pub fn put(&self, task: Uuid, session: Uuid) {
        let mut all = self.0.lock().unwrap_or_else(|error| error.into_inner());
        all.insert(task, session);
    }

    fn of(&self, task: Uuid) -> Option<Uuid> {
        let all = self.0.lock().unwrap_or_else(|error| error.into_inner());
        all.get(&task).copied()
    }
}

/// One thing that ended: an attempt of the worker, a check or a review.
#[derive(Debug, Serialize, ToSchema)]
pub struct ScreenStep {
    /// `worker`, `verify`, `review` or `other`.
    pub kind: String,
    pub text: String,
    pub at: DateTime<Utc>,
}

/// An agent of Kepler and its task.
#[derive(Debug, Serialize, ToSchema)]
pub struct TaskScreen {
    pub task_id: Uuid,
    pub run_id: Uuid,
    pub project_id: Uuid,
    pub title: String,
    pub agent: String,
    pub status: String,
    /// What the task ended with, in Kepler's words.
    pub result: Option<String>,
    /// Somebody works on it at this moment, and `now` is what they write.
    pub live: bool,
    pub now: Option<String>,
    /// What has ended, oldest first.
    pub steps: Vec<ScreenStep>,
}

pub fn router() -> Router<AppState> {
    Router::new().route("/api/v1/tasks/{task_id}/screen", get(task_screen))
}

#[utoipa::path(
    get,
    path = "/api/v1/tasks/{task_id}/screen",
    tag = "tasks",
    operation_id = "task_screen",
    params(("task_id" = Uuid, Path, description = "The task an agent works on")),
    responses(
        (status = 200, description = "What the agent of this task writes now, and what it wrote before", body = TaskScreen),
        (status = 401, description = "Unauthorized", body = ApiError),
        (status = 422, description = "Task not found", body = ApiError)
    )
)]
pub async fn task_screen(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(task_id): Path<Uuid>,
) -> Result<Json<TaskScreen>, ApiError> {
    guards::ensure_task_access(&state, &headers, task_id).await?;
    let (run_id, project_id, title, agent, status, result): (
        Uuid,
        Uuid,
        String,
        String,
        String,
        Option<String>,
    ) = sqlx::query_as(
        "SELECT t.run_id, r.project_id, t.title, t.agent, t.status, t.result_summary \
         FROM tasks t JOIN runs r ON r.id = t.run_id WHERE t.id = $1",
    )
    .bind(task_id)
    .fetch_one(&state.db)
    .await
    .map_err(ApiError::internal)?;
    // The end of each output is read by the database: a whole one can be megabytes.
    let mut rows: Vec<(String, String, DateTime<Utc>)> = sqlx::query_as(
        "SELECT kind, right(content, $3), created_at FROM tool_outputs \
         WHERE task_id = $1 ORDER BY created_at DESC LIMIT $2",
    )
    .bind(task_id)
    .bind(STEPS)
    .bind(4 * SHOWN as i32)
    .fetch_all(&state.db)
    .await
    .map_err(ApiError::internal)?;
    rows.reverse();
    let now = live(&state, task_id).await;
    Ok(Json(TaskScreen {
        task_id,
        run_id,
        project_id,
        title,
        agent,
        status,
        result,
        live: now.is_some(),
        now,
        steps: rows
            .into_iter()
            .map(|(kind, content, at)| ScreenStep {
                kind,
                text: plain(&content),
                at,
            })
            .collect(),
    }))
}

/// What the agent of this task has written so far, when it is at work.
async fn live(state: &AppState, task: Uuid) -> Option<String> {
    let session = state.screens.of(task)?;
    let seen = state.runtime.observe(session).await.ok()?;
    if seen.status != AgentSessionStatus::Running {
        return None;
    }
    let written = state.runtime.read_history(session).await.ok()?;
    Some(plain(&written))
}

/// The text without what colours it in a terminal.
pub(super) fn without_colours(text: &str) -> String {
    let mut clean = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\u{1b}' && chars.peek() == Some(&'[') {
            chars.next();
            for next in chars.by_ref() {
                if next.is_ascii_alphabetic() {
                    break;
                }
            }
        } else if c != '\r' {
            clean.push(c);
        }
    }
    clean
}

/// An output as a person reads it: a CLI that writes events is told in lines, the rest stays as it is.
fn plain(output: &str) -> String {
    let clean = without_colours(output);
    let lines: Vec<String> = clean
        .lines()
        .flat_map(|line| match serde_json::from_str::<Value>(line) {
            Ok(event) if event["type"].is_string() => told(&event),
            _ if line.starts_with("{\"type\"") => Vec::new(),
            _ => vec![line.trim_end().to_string()],
        })
        .collect();
    let text = lines.join("\n");
    let text = text.trim();
    let skip = text.chars().count().saturating_sub(SHOWN);
    text.chars().skip(skip).collect()
}

/// One event of a CLI: what it said, and the name of each tool it used with what it used it on.
fn told(event: &Value) -> Vec<String> {
    let blocks = event["message"]["content"].as_array();
    match event["type"].as_str() {
        Some("assistant") => blocks
            .into_iter()
            .flatten()
            .filter_map(|block| match block["type"].as_str() {
                Some("text") => block["text"].as_str().map(str::to_string),
                Some("tool_use") => Some(format!(
                    "› {}",
                    super::chat::claude::tool_label(
                        block["name"].as_str().unwrap_or("tool"),
                        &block["input"]
                    )
                )),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_screen_is_read_as_text() {
        assert_eq!(plain("\u{1b}[32mgreen\u{1b}[0m\r\nnext\n"), "green\nnext");
        let events = [
            r#"{"type":"system","subtype":"init"}"#,
            r#"{"type":"assistant","message":{"content":[{"type":"text","text":"I look."},{"type":"tool_use","name":"Bash","input":{"command":"ls src"}}]}}"#,
            r#"{"type":"user","message":{"content":[{"type":"tool_result","content":"a lot"}]}}"#,
        ];
        assert_eq!(plain(&events.join("\n")), "I look.\n› Bash ls src");
    }

    #[test]
    fn a_long_screen_keeps_its_end() {
        let long = format!("{}END", "a".repeat(SHOWN));
        let shown = plain(&long);
        assert_eq!(shown.chars().count(), SHOWN);
        assert!(shown.ends_with("END"));
    }
}
