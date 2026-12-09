use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use kepler_agent_adapters::GENERIC_CLI_RUNTIME;
use kepler_agent_runtime::{AgentRuntimeManager, RuntimeError};
use serde::{Deserialize, Serialize};
use thiserror::Error;
use tokio::sync::{broadcast, Semaphore};
use tokio::task::JoinSet;
use uuid::Uuid;

use crate::plan::{path_is_owned, PlanError, PlannedTask, SwarmPlan};
use crate::runner::{spawn_agent, tail, wait_for, AgentLaunch, Execution};
use crate::worktree::{Worktree, WorktreeError, WorktreeManager};

#[derive(Debug, Error)]
pub enum SwarmError {
    #[error("invalid plan: {0}")]
    Plan(#[from] PlanError),
    #[error("worktree error: {0}")]
    Worktree(#[from] WorktreeError),
    #[error("runtime error: {0}")]
    Runtime(#[from] RuntimeError),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SwarmConfig {
    /// Maximum number of agents running at the same time.
    pub max_parallel: usize,
    /// Git ref every task branches from.
    pub base_ref: String,
    pub worker: AgentLaunch,
    /// Shell command run in the task worktree after the worker. Must exit 0.
    pub verify_command: Option<String>,
    /// Extra attempts after a failed worker run or failed verification.
    pub max_retries: u32,
    /// Append ownership rules and verifier feedback to the prompt.
    pub inject_guidance: bool,
    /// Remove the worktree directories of succeeded tasks (branches are kept).
    pub cleanup_worktrees: bool,
    pub output_limit: usize,
}

impl SwarmConfig {
    pub fn new(worker: AgentLaunch) -> Self {
        Self {
            max_parallel: 4,
            base_ref: "HEAD".to_string(),
            worker,
            verify_command: None,
            max_retries: 1,
            inject_guidance: true,
            cleanup_worktrees: true,
            output_limit: 8000,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum SwarmEvent {
    WaveStarted {
        wave: usize,
        tasks: Vec<String>,
    },
    TaskStarted {
        task_id: String,
        attempt: u32,
    },
    TaskFinished {
        task_id: String,
        succeeded: bool,
        detail: String,
    },
    Integrated {
        branch: Option<String>,
        conflicts: Vec<String>,
    },
    Finished {
        success: bool,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "status", content = "detail", rename_all = "snake_case")]
pub enum TaskOutcome {
    Succeeded,
    Failed(String),
    Skipped(String),
    Cancelled,
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskReport {
    pub task_id: String,
    pub outcome: TaskOutcome,
    pub attempts: u32,
    pub branch: Option<String>,
    pub worktree_path: Option<PathBuf>,
    pub changed_files: Vec<String>,
    pub worker_output: String,
    pub verify_output: Option<String>,
}

impl TaskReport {
    fn new(task_id: &str) -> Self {
        Self {
            task_id: task_id.to_string(),
            outcome: TaskOutcome::Failed("not started".to_string()),
            attempts: 0,
            branch: None,
            worktree_path: None,
            changed_files: Vec::new(),
            worker_output: String::new(),
            verify_output: None,
        }
    }

    pub fn succeeded(&self) -> bool {
        self.outcome == TaskOutcome::Succeeded
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct SwarmReport {
    pub swarm_id: Uuid,
    pub goal: String,
    pub tasks: Vec<TaskReport>,
    pub integration_branch: Option<String>,
    pub conflicts: Vec<String>,
    pub success: bool,
}

#[derive(Clone)]
pub struct SwarmEngine {
    manager: AgentRuntimeManager,
    worktrees: WorktreeManager,
    config: Arc<SwarmConfig>,
    cancelled: Arc<AtomicBool>,
    sessions: Arc<Mutex<Vec<Uuid>>>,
    events: broadcast::Sender<SwarmEvent>,
}

impl SwarmEngine {
    pub fn new(
        manager: AgentRuntimeManager,
        worktrees: WorktreeManager,
        config: SwarmConfig,
    ) -> Self {
        let (events, _) = broadcast::channel(256);
        Self {
            manager,
            worktrees,
            config: Arc::new(config),
            cancelled: Arc::new(AtomicBool::new(false)),
            sessions: Arc::new(Mutex::new(Vec::new())),
            events,
        }
    }

    pub fn subscribe(&self) -> broadcast::Receiver<SwarmEvent> {
        self.events.subscribe()
    }

    /// Stops scheduling new work and terminates every session started by this engine.
    pub async fn kill_switch(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
        let ids: Vec<Uuid> = match self.sessions.lock() {
            Ok(sessions) => sessions.clone(),
            Err(_) => Vec::new(),
        };
        for id in ids {
            let _ = self.manager.terminate(id).await;
        }
    }

    pub async fn run(&self, plan: SwarmPlan) -> Result<SwarmReport, SwarmError> {
        let waves = plan.waves()?;
        let swarm_id = Uuid::new_v4();
        let semaphore = Arc::new(Semaphore::new(self.config.max_parallel.max(1)));
        let mut done: BTreeMap<String, TaskReport> = BTreeMap::new();

        for (number, wave) in waves.iter().enumerate() {
            let ids: Vec<String> = wave.iter().map(|i| plan.tasks[*i].id.clone()).collect();
            self.emit(SwarmEvent::WaveStarted {
                wave: number,
                tasks: ids,
            });

            let mut set: JoinSet<TaskReport> = JoinSet::new();
            for &index in wave {
                let task = plan.tasks[index].clone();

                if self.is_cancelled() {
                    let mut report = TaskReport::new(&task.id);
                    report.outcome = TaskOutcome::Cancelled;
                    done.insert(task.id.clone(), report);
                    continue;
                }

                let blocked = task
                    .depends_on
                    .iter()
                    .find(|dependency| !done.get(*dependency).is_some_and(TaskReport::succeeded));
                if let Some(dependency) = blocked {
                    let mut report = TaskReport::new(&task.id);
                    report.outcome =
                        TaskOutcome::Skipped(format!("dependency {dependency} did not succeed"));
                    done.insert(task.id.clone(), report);
                    continue;
                }

                let dependency_branches: Vec<String> = task
                    .depends_on
                    .iter()
                    .filter_map(|dependency| done.get(dependency).and_then(|r| r.branch.clone()))
                    .collect();
                let engine = self.clone();
                let semaphore = semaphore.clone();
                set.spawn(async move {
                    engine
                        .run_task(swarm_id, task, dependency_branches, semaphore)
                        .await
                });
            }

            while let Some(joined) = set.join_next().await {
                match joined {
                    Ok(report) => {
                        done.insert(report.task_id.clone(), report);
                    }
                    Err(error) => tracing::error!(%error, "swarm task panicked"),
                }
            }
        }

        let succeeded: Vec<String> = plan
            .tasks
            .iter()
            .filter(|t| done.get(&t.id).is_some_and(TaskReport::succeeded))
            .map(|t| t.id.clone())
            .collect();

        let mut integration_branch = None;
        let mut conflicts = Vec::new();
        if !succeeded.is_empty() && !self.is_cancelled() {
            match self.integrate(swarm_id, &succeeded, &done).await {
                Ok((branch, failed)) => {
                    integration_branch = Some(branch);
                    conflicts = failed;
                }
                Err(error) => conflicts.push(format!("integration failed: {error}")),
            }
        }
        self.emit(SwarmEvent::Integrated {
            branch: integration_branch.clone(),
            conflicts: conflicts.clone(),
        });

        if self.config.cleanup_worktrees {
            for id in &succeeded {
                if let Some(report) = done.get(id) {
                    if let (Some(branch), Some(path)) = (&report.branch, &report.worktree_path) {
                        let worktree = Worktree {
                            branch: branch.clone(),
                            path: path.clone(),
                        };
                        let _ = self.worktrees.remove(&worktree, false).await;
                    }
                }
            }
        }

        let tasks: Vec<TaskReport> = plan
            .tasks
            .iter()
            .map(|t| {
                done.remove(&t.id).unwrap_or_else(|| {
                    let mut report = TaskReport::new(&t.id);
                    report.outcome = TaskOutcome::Failed("task panicked".to_string());
                    report
                })
            })
            .collect();

        let success = tasks.iter().all(TaskReport::succeeded)
            && conflicts.is_empty()
            && integration_branch.is_some();
        self.emit(SwarmEvent::Finished { success });

        Ok(SwarmReport {
            swarm_id,
            goal: plan.goal,
            tasks,
            integration_branch,
            conflicts,
            success,
        })
    }

    async fn integrate(
        &self,
        swarm_id: Uuid,
        ids: &[String],
        done: &BTreeMap<String, TaskReport>,
    ) -> Result<(String, Vec<String>), SwarmError> {
        let worktree = self
            .worktrees
            .create(swarm_id, "integration", &self.config.base_ref)
            .await?;
        let mut conflicts = Vec::new();
        for id in ids {
            let Some(branch) = done.get(id).and_then(|r| r.branch.as_ref()) else {
                continue;
            };
            match self.worktrees.merge(&worktree, branch).await {
                Ok(()) => {}
                Err(WorktreeError::MergeConflict { .. }) => conflicts.push(id.clone()),
                Err(error) => return Err(error.into()),
            }
        }
        self.worktrees.remove(&worktree, false).await?;
        Ok((worktree.branch, conflicts))
    }

    async fn run_task(
        &self,
        swarm_id: Uuid,
        task: PlannedTask,
        dependency_branches: Vec<String>,
        semaphore: Arc<Semaphore>,
    ) -> TaskReport {
        let mut report = TaskReport::new(&task.id);
        let permit = match semaphore.acquire_owned().await {
            Ok(permit) => permit,
            Err(_) => {
                report.outcome = TaskOutcome::Failed("scheduler closed".to_string());
                return report;
            }
        };

        if let Err(error) = self
            .run_task_inner(swarm_id, &task, &dependency_branches, &mut report)
            .await
        {
            report.outcome = TaskOutcome::Failed(error.to_string());
        }
        drop(permit);

        let detail = match &report.outcome {
            TaskOutcome::Succeeded => "ok".to_string(),
            TaskOutcome::Failed(reason) | TaskOutcome::Skipped(reason) => reason.clone(),
            TaskOutcome::Cancelled => "cancelled".to_string(),
        };
        self.emit(SwarmEvent::TaskFinished {
            task_id: task.id.clone(),
            succeeded: report.succeeded(),
            detail,
        });
        report
    }

    async fn run_task_inner(
        &self,
        swarm_id: Uuid,
        task: &PlannedTask,
        dependency_branches: &[String],
        report: &mut TaskReport,
    ) -> Result<(), SwarmError> {
        let worktree = self
            .worktrees
            .create(
                swarm_id,
                &format!("task-{}", task.id),
                &self.config.base_ref,
            )
            .await?;
        report.branch = Some(worktree.branch.clone());
        report.worktree_path = Some(worktree.path.clone());

        for branch in dependency_branches {
            self.worktrees.merge(&worktree, branch).await?;
        }
        let before = self.worktrees.head(&worktree).await?;

        let mut feedback: Option<String> = None;
        for attempt in 1..=self.config.max_retries + 1 {
            if self.is_cancelled() {
                report.outcome = TaskOutcome::Cancelled;
                return Ok(());
            }
            report.attempts = attempt;
            self.emit(SwarmEvent::TaskStarted {
                task_id: task.id.clone(),
                attempt,
            });

            match self
                .attempt(task, &worktree, &before, feedback.as_deref(), report)
                .await?
            {
                Ok(()) => {
                    report.outcome = TaskOutcome::Succeeded;
                    return Ok(());
                }
                Err(reason) => {
                    report.outcome = TaskOutcome::Failed(reason.clone());
                    feedback = Some(reason);
                }
            }
        }
        Ok(())
    }

    /// One worker run plus its checks. The inner `Err` is a rejected attempt, not an engine error.
    async fn attempt(
        &self,
        task: &PlannedTask,
        worktree: &Worktree,
        before: &str,
        feedback: Option<&str>,
        report: &mut TaskReport,
    ) -> Result<Result<(), String>, SwarmError> {
        let prompt = self.build_prompt(task, feedback);
        let execution = self
            .run_agent(&self.config.worker, &prompt, &worktree.path)
            .await?;
        report.worker_output = tail(&execution.output, self.config.output_limit);
        if !execution.succeeded() {
            return Ok(Err(format!(
                "worker ended with status {:?} and exit code {:?}",
                execution.status, execution.exit_code
            )));
        }

        self.worktrees
            .commit_all(worktree, &format!("swarm: {}", task.id))
            .await?;
        let changed = self.worktrees.changed_since(worktree, before).await?;
        report.changed_files = changed.clone();

        let outside: Vec<&str> = changed
            .iter()
            .filter(|file| {
                !task.owned_paths.is_empty()
                    && !task
                        .owned_paths
                        .iter()
                        .any(|owned| path_is_owned(file, owned))
            })
            .map(String::as_str)
            .collect();
        if !outside.is_empty() {
            let message = format!("wrote outside owned paths: {}", outside.join(", "));
            self.worktrees.reset_hard(worktree, before).await?;
            report.changed_files.clear();
            return Ok(Err(message));
        }
        if changed.is_empty() {
            return Ok(Err("worker produced no changes".to_string()));
        }

        if let Some(command) = &self.config.verify_command {
            let launch = self.verify_launch();
            let verification = self.run_agent(&launch, command, &worktree.path).await?;
            report.verify_output = Some(tail(&verification.output, self.config.output_limit));
            if !verification.succeeded() {
                return Ok(Err(format!(
                    "verification failed ({:?}):\n{}",
                    verification.status,
                    tail(&verification.output, 2000)
                )));
            }
        }

        Ok(Ok(()))
    }

    fn build_prompt(&self, task: &PlannedTask, feedback: Option<&str>) -> String {
        let mut prompt = task.prompt.clone();
        if !self.config.inject_guidance {
            return prompt;
        }
        if !task.owned_paths.is_empty() {
            prompt.push_str(&format!(
                "\n\nYou may only create or modify these paths: {}. Changes anywhere else are rejected.",
                task.owned_paths.join(", ")
            ));
        }
        if let Some(feedback) = feedback {
            prompt.push_str(&format!(
                "\n\nYour previous attempt was rejected:\n{feedback}\nFix the problem and try again."
            ));
        }
        prompt
    }

    fn verify_launch(&self) -> AgentLaunch {
        AgentLaunch {
            runtime: GENERIC_CLI_RUNTIME.to_string(),
            command: "sh".to_string(),
            base_args: vec!["-c".to_string()],
            model: None,
            timeout_secs: self.config.worker.timeout_secs,
        }
    }

    async fn run_agent(
        &self,
        launch: &AgentLaunch,
        prompt: &str,
        directory: &Path,
    ) -> Result<Execution, SwarmError> {
        let snapshot = spawn_agent(&self.manager, launch, prompt, directory).await?;
        if let Ok(mut sessions) = self.sessions.lock() {
            sessions.push(snapshot.id);
        }
        let limit = Duration::from_secs(launch.timeout_secs.unwrap_or(3600) + 30);
        Ok(wait_for(&self.manager, snapshot.id, limit).await?)
    }

    fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::SeqCst)
    }

    fn emit(&self, event: SwarmEvent) {
        let _ = self.events.send(event);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testutil::{git_stdout, init_repo, unique_dir};

    fn config(verify: Option<&str>, retries: u32) -> SwarmConfig {
        let mut config = SwarmConfig::new(AgentLaunch {
            runtime: GENERIC_CLI_RUNTIME.to_string(),
            command: "sh".to_string(),
            base_args: vec!["-c".to_string()],
            model: None,
            timeout_secs: Some(30),
        });
        config.inject_guidance = false;
        config.max_retries = retries;
        config.verify_command = verify.map(str::to_string);
        config
    }

    fn task(id: &str, script: &str, deps: &[&str], owned: &[&str]) -> PlannedTask {
        PlannedTask {
            id: id.to_string(),
            prompt: script.to_string(),
            owned_paths: owned.iter().map(|p| p.to_string()).collect(),
            depends_on: deps.iter().map(|d| d.to_string()).collect(),
        }
    }

    fn setup(config: SwarmConfig) -> (SwarmEngine, PathBuf, PathBuf) {
        let repo = init_repo();
        let root = unique_dir("worktrees");
        let engine = SwarmEngine::new(
            AgentRuntimeManager::new(),
            WorktreeManager::new(&repo, &root),
            config,
        );
        (engine, repo, root)
    }

    fn teardown(repo: &Path, root: &Path) {
        let _ = std::fs::remove_dir_all(repo);
        let _ = std::fs::remove_dir_all(root);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 4)]
    async fn runs_a_diamond_and_integrates_every_branch() {
        let (engine, repo, root) = setup(config(Some("true"), 0));
        let mut events = engine.subscribe();

        let report = engine
            .run(SwarmPlan {
                goal: "diamond".to_string(),
                tasks: vec![
                    task("a", "echo alpha > a.txt", &[], &["a.txt"]),
                    task("b", "echo beta > b.txt", &[], &["b.txt"]),
                    task("c", "cat a.txt b.txt > c.txt", &["a", "b"], &["c.txt"]),
                ],
            })
            .await
            .expect("swarm runs");

        assert!(report.success, "report: {report:?}");
        assert!(report.tasks.iter().all(TaskReport::succeeded));
        assert_eq!(report.tasks[2].changed_files, vec!["c.txt".to_string()]);
        assert!(report.conflicts.is_empty());

        let branch = report.integration_branch.expect("integration branch");
        let merged = git_stdout(&repo, &["show", &format!("{branch}:c.txt")]);
        assert!(merged.contains("alpha") && merged.contains("beta"));

        let mut finished = false;
        while let Ok(event) = events.try_recv() {
            if matches!(event, SwarmEvent::Finished { success: true }) {
                finished = true;
            }
        }
        assert!(finished, "Finished event must be published");
        teardown(&repo, &root);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 4)]
    async fn rejects_writes_outside_owned_paths_and_skips_dependents() {
        let (engine, repo, root) = setup(config(None, 0));

        let report = engine
            .run(SwarmPlan {
                goal: "ownership".to_string(),
                tasks: vec![
                    task("a", "echo x > z.txt", &[], &["a.txt"]),
                    task("b", "echo y > b.txt", &["a"], &["b.txt"]),
                ],
            })
            .await
            .expect("swarm runs");

        assert!(!report.success);
        assert!(
            matches!(&report.tasks[0].outcome, TaskOutcome::Failed(r) if r.contains("outside owned paths"))
        );
        assert!(matches!(report.tasks[1].outcome, TaskOutcome::Skipped(_)));
        teardown(&repo, &root);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 4)]
    async fn failing_verification_fails_the_task() {
        let (engine, repo, root) = setup(config(Some("false"), 0));

        let report = engine
            .run(SwarmPlan {
                goal: "verify".to_string(),
                tasks: vec![task("a", "echo x > a.txt", &[], &[])],
            })
            .await
            .expect("swarm runs");

        assert!(!report.success);
        assert!(
            matches!(&report.tasks[0].outcome, TaskOutcome::Failed(r) if r.contains("verification failed"))
        );
        teardown(&repo, &root);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 4)]
    async fn retries_after_a_rejected_attempt() {
        let (engine, repo, root) = setup(config(Some("test -f a.txt"), 1));
        let script = "if [ -f .attempt ]; then echo ok > a.txt; else touch .attempt; fi";

        let report = engine
            .run(SwarmPlan {
                goal: "retry".to_string(),
                tasks: vec![task("a", script, &[], &[])],
            })
            .await
            .expect("swarm runs");

        assert!(report.success, "report: {report:?}");
        assert_eq!(report.tasks[0].attempts, 2);
        teardown(&repo, &root);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 4)]
    async fn reports_conflicts_between_independent_branches() {
        let (engine, repo, root) = setup(config(None, 0));

        let report = engine
            .run(SwarmPlan {
                goal: "conflict".to_string(),
                tasks: vec![
                    task("a", "echo left > same.txt", &[], &[]),
                    task("b", "echo right > same.txt", &[], &[]),
                ],
            })
            .await
            .expect("swarm runs");

        assert!(report.tasks.iter().all(TaskReport::succeeded));
        assert_eq!(report.conflicts.len(), 1);
        assert!(!report.success);
        teardown(&repo, &root);
    }
}
