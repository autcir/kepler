//! Dispatch: turn validated orders into isolated workers.
//!
//! One order becomes one task, one worktree, one branch and one worker process. The engine is
//! `kepler-swarm-engine`, which owns the waves, the file perimeter, the retries and the report;
//! this module only decides which agent runs each order and records the outcome on the run.

use std::collections::BTreeMap;
use std::path::PathBuf;

use kepler_swarm_engine::{
    AgentLaunch, PlannedTask, SwarmConfig, SwarmEngine, SwarmPlan, TaskOutcome, TaskReport,
    WorktreeManager,
};
use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;

use super::orders::Order;
use crate::error::ApiError;
use crate::state::AppState;

/// The CLI that runs an order, from the `model:` line. The segment before the slash names the
/// runtime, the rest is the model id the CLI receives.
pub fn launch_for_order(order: &Order) -> Result<AgentLaunch, String> {
    let raw = order.model.trim();
    let (alias, model) = raw.split_once('/').unwrap_or((raw, ""));
    let model = model.trim();
    if model.is_empty() {
        return Err(format!(
            "The order names \"{raw}\": write `<runtime>/<model>`, for example `opencode/nemotron-3-nano`."
        ));
    }
    let (runtime, binary) = match alias.trim().to_ascii_lowercase().as_str() {
        "opencode" => ("opencode", "opencode"),
        "claude" | "claude_code" | "claude-code" => ("claude_code", "claude"),
        "codex" | "codex-cli" => ("codex", "codex"),
        "gemini" | "gemini_cli" | "gemini-cli" => ("gemini_cli", "gemini"),
        "qwen" | "qwen_code" | "qwen-code" => ("qwen_code", "qwen"),
        "cursor" | "cursor-agent" => ("cursor", "cursor-agent"),
        "aider" => ("aider", "aider"),
        "antigravity" | "agy" => ("antigravity", "antigravity"),
        other => {
            return Err(format!(
                "Unknown runtime \"{other}\" in \"{raw}\": use opencode, claude, codex, gemini, qwen, cursor, aider or antigravity."
            ))
        }
    };
    Ok(AgentLaunch {
        runtime: runtime.to_string(),
        command: binary.to_string(),
        base_args: Vec::new(),
        model: Some(model.to_string()),
        fallbacks: Vec::new(),
        timeout_secs: Some(900),
        env: BTreeMap::new(),
    })
}

/// The readable part of a task: the stem of its first file, so `src/greet.rs` becomes `greet`.
fn task_name(order: &Order) -> String {
    order
        .files
        .first()
        .and_then(|file| file.rsplit(['/', '\\']).next())
        .map(|name| name.split('.').next().unwrap_or(name))
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .unwrap_or("order")
        .to_string()
}

/// Builds the plan and refuses it before any work starts: duplicate task names, overlapping
/// perimeters in the same wave and unknown runtimes are all rejected here.
pub fn plan_for_orders(goal: &str, orders: &[Order]) -> Result<SwarmPlan, String> {
    let mut tasks = Vec::with_capacity(orders.len());
    for order in orders {
        tasks.push(PlannedTask {
            id: task_name(order),
            prompt: order.mandate(),
            owned_paths: order.files.clone(),
            depends_on: Vec::new(),
            launch: Some(launch_for_order(order)?),
        });
    }
    let plan = SwarmPlan {
        goal: goal.to_string(),
        tasks,
    };
    plan.waves().map_err(|error| error.to_string())?;
    Ok(plan)
}

/// Where the worktrees live: outside the repository, one directory per run.
fn worktree_root(run_id: Uuid) -> Result<PathBuf, ApiError> {
    if let Some(root) = std::env::var_os("KEPLER_WORKTREE_ROOT") {
        return Ok(PathBuf::from(root).join(run_id.to_string()));
    }
    match std::env::var_os("HOME") {
        Some(home) => Ok(PathBuf::from(home)
            .join(".cache/kepler/worktrees")
            .join(run_id.to_string())),
        None => Err(ApiError::validation(
            "HOME is not set, so the worktree root cannot be chosen.",
        )),
    }
}

async fn repository_root(state: &AppState, project_id: Uuid) -> Result<String, ApiError> {
    let root: Option<String> = sqlx::query_scalar(
        "SELECT root_path FROM knowledge_repositories WHERE project_id = $1 ORDER BY indexed_at DESC LIMIT 1",
    )
    .bind(project_id)
    .fetch_optional(&state.db)
    .await
    .map_err(ApiError::internal)?;
    root.ok_or_else(|| {
        ApiError::validation("This project has no indexed repository: add one before dispatching.")
    })
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct DispatchedTask {
    pub task_id: Uuid,
    pub order_index: usize,
    pub title: String,
    pub agent: String,
}

/// Creates one task per order, starts the workers in the background and returns immediately.
/// The outcome is written on each task and on the run, and published on the run event stream.
pub async fn dispatch_run(
    state: &AppState,
    run_id: Uuid,
    orders: Vec<Order>,
) -> Result<Vec<DispatchedTask>, ApiError> {
    let run = state
        .swarm
        .get_run(run_id)
        .await
        .map_err(ApiError::internal)?
        .ok_or_else(|| ApiError::validation("Run not found"))?;
    let root = repository_root(state, run.project_id).await?;
    let plan = plan_for_orders(&run.goal, &orders).map_err(ApiError::validation)?;

    let plan_ids: Vec<String> = plan.tasks.iter().map(|task| task.id.clone()).collect();
    let mut spawned = Vec::with_capacity(orders.len());
    let mut dispatched = Vec::with_capacity(orders.len());
    for (index, order) in orders.iter().enumerate() {
        let task = state
            .swarm
            .create_task(
                run_id,
                order.model.clone(),
                order.goal.clone(),
                Vec::new(),
                order.check.join("\n"),
            )
            .await
            .map_err(ApiError::internal)?;
        let record = DispatchedTask {
            task_id: task.id,
            order_index: index,
            title: task.title,
            agent: task.agent,
        };
        spawned.push(record.clone());
        dispatched.push((record, plan_ids[index].clone()));
    }

    state
        .swarm
        .update_run(run_id, "executing".into(), run.current_round)
        .await
        .map_err(ApiError::internal)?;

    let worktrees = worktree_root(run_id)?;
    let worker = plan
        .tasks
        .first()
        .and_then(|task| task.launch.clone())
        .ok_or_else(|| ApiError::validation("No order to dispatch."))?;
    let state = state.clone();
    tokio::spawn(async move {
        run_workers(state, run_id, plan, dispatched, root, worktrees, worker).await;
    });

    Ok(spawned)
}

async fn run_workers(
    state: AppState,
    run_id: Uuid,
    plan: SwarmPlan,
    tasks: Vec<(DispatchedTask, String)>,
    root: String,
    worktrees: PathBuf,
    worker: AgentLaunch,
) {
    let parallel = std::env::var("KEPLER_DISPATCH_PARALLEL")
        .ok()
        .and_then(|value| value.parse::<usize>().ok())
        .filter(|value| *value > 0)
        .unwrap_or(4);
    let engine = SwarmEngine::new(
        state.runtime.clone(),
        WorktreeManager::new(&root, &worktrees).with_flat_prefix("work"),
        SwarmConfig {
            max_parallel: parallel,
            base_ref: "HEAD".to_string(),
            worker,
            verify_command: None,
            max_retries: 1,
            silence_secs: Some(120),
            task_timeout_secs: Some(1800),
            inject_guidance: true,
            cleanup_worktrees: false,
            output_limit: 4000,
            board_dir: None,
        },
    );

    match engine.run(plan).await {
        Ok(report) => {
            let by_name: BTreeMap<String, &TaskReport> = report
                .tasks
                .iter()
                .map(|task| (task.task_id.clone(), task))
                .collect();
            for (dispatched, plan_id) in &tasks {
                let Some(result) = by_name.get(plan_id) else {
                    continue;
                };
                record_task(&state, run_id, dispatched, result).await;
            }
            let failed = report.tasks.iter().any(|task| !task.succeeded());
            finish_run(&state, run_id, failed, &report.conflicts).await;
        }
        Err(error) => {
            let message = error.to_string();
            for (dispatched, _) in &tasks {
                let result = TaskReport {
                    task_id: String::new(),
                    outcome: TaskOutcome::Failed(message.clone()),
                    attempts: 0,
                    branch: None,
                    worktree_path: None,
                    changed_files: Vec::new(),
                    exit_code: None,
                    models: Vec::new(),
                    worker_output: String::new(),
                    verify_output: None,
                };
                record_task(&state, run_id, dispatched, &result).await;
            }
            finish_run(&state, run_id, true, &[message]).await;
        }
    }
}

/// A failed or skipped worker makes the task fail, so QA cannot pass a run where a worker died.
fn outcome_status(outcome: &TaskOutcome) -> (&'static str, String) {
    match outcome {
        TaskOutcome::Succeeded => ("done", "succeeded".to_string()),
        TaskOutcome::Failed(reason) => ("failed", format!("failed: {reason}")),
        TaskOutcome::Skipped(reason) => ("failed", format!("skipped: {reason}")),
        TaskOutcome::Cancelled => ("failed", "cancelled".to_string()),
    }
}

async fn record_task(
    state: &AppState,
    run_id: Uuid,
    dispatched: &DispatchedTask,
    result: &TaskReport,
) {
    let (status, outcome) = outcome_status(&result.outcome);
    let summary = format!(
        "{outcome}; exit_code={:?}; branch={:?}; files={:?}",
        result.exit_code, result.branch, result.changed_files
    );
    if let Err(error) = state
        .swarm
        .update_task(
            dispatched.task_id,
            status.to_string(),
            Some(summary.clone()),
        )
        .await
    {
        tracing::warn!(%error, task = %dispatched.task_id, "failed to record the worker outcome");
    }
    let _ = state
        .swarm
        .append_event(
            run_id,
            dispatched.agent.clone(),
            "task_dispatched".to_string(),
            serde_json::json!({
                "task_id": dispatched.task_id,
                "status": status,
                "exit_code": result.exit_code,
                "changed_files": result.changed_files,
            }),
        )
        .await;
}

async fn finish_run(state: &AppState, run_id: Uuid, failed: bool, conflicts: &[String]) {
    let status = if failed { "failed" } else { "done" };
    if let Err(error) = state.swarm.update_run(run_id, status.to_string(), 0).await {
        tracing::warn!(%error, %run_id, "failed to record the run outcome");
    }
    let _ = state
        .swarm
        .append_event(
            run_id,
            "orchestrator".to_string(),
            "run_finished".to_string(),
            serde_json::json!({ "status": status, "conflicts": conflicts }),
        )
        .await;
}

#[cfg(test)]
mod tests {
    use super::*;

    fn order(model: &str, files: &[&str]) -> Order {
        Order {
            model: model.to_string(),
            kind: "file".to_string(),
            files: files.iter().map(|file| file.to_string()).collect(),
            read: Vec::new(),
            goal: "Do the thing.".to_string(),
            steps: files
                .iter()
                .map(|file| format!("Create `{file}`."))
                .collect(),
            check: vec!["It exists.".to_string()],
        }
    }

    #[test]
    fn maps_a_model_line_to_the_cli_that_runs_it() {
        let launch = launch_for_order(&order("opencode/nemotron-3-nano", &["src/a.rs"])).unwrap();
        assert_eq!(launch.runtime, "opencode");
        assert_eq!(launch.command, "opencode");
        assert_eq!(launch.model.as_deref(), Some("nemotron-3-nano"));

        let claude = launch_for_order(&order("claude/sonnet", &["src/a.rs"])).unwrap();
        assert_eq!(claude.runtime, "claude_code");
        assert_eq!(claude.command, "claude");

        assert!(launch_for_order(&order("opencode", &["src/a.rs"])).is_err());
        assert!(launch_for_order(&order("nope/x", &["src/a.rs"])).is_err());
    }

    #[test]
    fn a_worker_that_failed_or_was_skipped_cannot_be_done() {
        assert_eq!(outcome_status(&TaskOutcome::Succeeded).0, "done");
        assert_eq!(
            outcome_status(&TaskOutcome::Failed("exit code 1".into())).0,
            "failed"
        );
        assert_eq!(
            outcome_status(&TaskOutcome::Skipped("dependency failed".into())).0,
            "failed"
        );
        assert_eq!(outcome_status(&TaskOutcome::Cancelled).0, "failed");
    }

    #[test]
    fn builds_one_task_per_order_and_refuses_overlapping_perimeters() {
        let plan = plan_for_orders(
            "goal",
            &[
                order("opencode/a", &["src/a.rs"]),
                order("claude/sonnet", &["src/b.rs"]),
            ],
        )
        .expect("valid plan");
        assert_eq!(plan.tasks.len(), 2);
        assert_eq!(plan.tasks[0].id, "a");
        assert_eq!(
            plan.tasks[1].launch.as_ref().unwrap().runtime,
            "claude_code",
            "each task keeps the runtime its own order named"
        );

        let overlap = plan_for_orders(
            "goal",
            &[
                order("opencode/a", &["src/lib.rs"]),
                order("opencode/b", &["src"]),
            ],
        );
        assert!(overlap.is_err(), "overlapping perimeters must be refused");

        let duplicate = plan_for_orders(
            "goal",
            &[
                order("opencode/a", &["src/a.rs"]),
                order("opencode/a", &["test/a.rs"]),
            ],
        );
        assert!(duplicate.is_err(), "two tasks cannot share a name");
    }
}
