# Swarm engine (`kepler-swarm-engine`)

Parallel multi-agent execution on top of `kepler-agent-runtime`. It plays the role of Antigravity's `/swarm`, but runs any CLI the runtime supports (`claude_code`, `codex`, `gemini_cli`, `opencode`, `generic_cli`, ...).

## Pipeline

```text
plan -> waves (DAG) -> per task: worktree -> worker -> commit -> ownership check -> verifier
     -> retry with feedback -> integration branch (merge of every succeeded task)
```

| Step | Behaviour |
|---|---|
| Plan | `SwarmPlan` with `depends_on` and `owned_paths`. Rejects empty plans, duplicate ids, unknown dependencies and cycles. |
| Waves | Tasks whose dependencies are done run together, up to `max_parallel`. Parallel tasks must not own overlapping paths (directory-boundary aware). |
| Isolation | One Git worktree and branch per task: `swarm/<swarm>/task-<id>`. Dependent tasks start from the base ref and merge their dependencies' branches first. |
| Worker | Started through `AgentRuntimeManager::spawn`, so the existing env sanitisation, timeout and kill switch apply. |
| Ownership | After the worker, the diff since the pre-run HEAD must stay inside `owned_paths`; otherwise the task is reset and rejected. |
| Verifier | Optional `verify_command` runs as a separate `generic_cli` session in the same worktree and must exit 0. |
| Retry | `max_retries` extra attempts; the rejection reason is appended to the prompt when `inject_guidance` is on. |
| Integration | Succeeded branches are merged into `swarm/<swarm>/integration`. Conflicts are aborted and reported, never auto-resolved. |
| Events | `SwarmEngine::subscribe()` yields `SwarmEvent`s (wave, task started/finished, integrated, finished), ready for SSE. |
| Kill switch | `SwarmEngine::kill_switch()` stops scheduling and terminates only this engine's sessions. |

## Usage

```rust
let engine = SwarmEngine::new(
    AgentRuntimeManager::new(),
    WorktreeManager::new("/path/to/repo", "/tmp/kepler-swarm"),
    SwarmConfig::new(AgentLaunch {
        runtime: "claude_code".into(),
        command: "claude".into(),
        base_args: vec![],
        model: None,
        timeout_secs: Some(900),
    }),
);
let report = engine.run(plan).await?;
```

## Not done yet

- Persistence: no table stores swarms or tasks yet. A migration plus `agent_sessions.run_id` / `task_id` linkage is the next step.
- Control plane: no `/api/v1/swarms` routes, so no OpenAPI change and no SSE stream.
- CLI: no `kepler swarm run plan.json` command.
- Planner: plans are supplied by the caller; an LLM planner that emits `SwarmPlan` JSON is not included.
- Browser agent: not part of this crate.

## Verification

The crate has unit tests for the DAG and path rules, and integration tests that use real `git` and `sh` (diamond with integration, ownership rejection, failing verifier, retry, merge conflict). It was written without a local Rust toolchain, so the first compile and `cargo fmt` run happen in CI.
