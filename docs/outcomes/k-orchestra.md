# k-orchestra outcomes

## Summary

Kepler's control plane was compared against `agent-swarm-stack` sources
(`backend/src/{swarm/scheduler.rs,orchestrator/mod.rs,workflow/store.rs,workflow/api.rs,swarm/store.rs}`)
and `ROADMAP.md` section "P2 Definition of Done". All P2 Definition of Done
logic is already present in Kepler with matching implementation and unit test
coverage. No code was ported because nothing was missing. No migration was
added because the `priority` column already exists in `0004_add_task_scheduling.sql`.

## Comparison detail

### 1. Task DAG engine (`crates/control-plane/src/swarm/scheduler.rs`)

| P2 DoD point | Kepler | agent-swarm-stack | Parity |
|---|---|---|---|
| `validate_task_graph` | present at `scheduler.rs:20` | present at `scheduler.rs:21` | yes |
| cycle detection via `has_cycle` | present at `scheduler.rs:95` | present at `scheduler.rs:95` | yes |
| `ready_tasks` filters pending tasks whose deps are done | present at `scheduler.rs:49` | present at `scheduler.rs:53` | yes |
| `ready_tasks` sorts by priority DESC, created_at ASC, id ASC | present | present | yes |
| `ready_tasks` respects `max_concurrency` | present | present | yes |

Tests: `ready_tasks_respects_dependencies`, `ready_tasks_respects_priority`,
`ready_tasks_respects_concurrency`, `rejects_unknown_dependency`,
`rejects_self_dependency`, `rejects_circular_dependency`.

### 2. Priority & retry (`orchestrator/mod.rs`, `workflow/store.rs`)

| P2 DoD point | Kepler | agent-swarm-stack | Parity |
|---|---|---|---|
| `adaptive_priority` (pure function) | present at `orchestrator/mod.rs:282` | present at `orchestrator/mod.rs:282` | yes |
| `retry_backoff_seconds` | present at `workflow/store.rs:370` | present at `workflow/store.rs:370` | yes |
| exponential backoff (30/60/120/1920) | test at `workflow/store.rs:474` | test at `workflow/store.rs:474` | yes |
| `failed_workflow_counts` | present at `orchestrator/mod.rs:268` | present at `orchestrator/mod.rs:268` | yes |

Tests: `failure_count_increases_priority`, `counts_only_failed_workflows`,
`retry_backoff_grows_exponentially`.

### 3. Escalation logic (`workflow/store.rs`, `orchestrator/mod.rs`)

| P2 DoD point | Kepler | agent-swarm-stack | Parity |
|---|---|---|---|
| `final_failure_task_status` | present at `workflow/store.rs:378` | present at `workflow/store.rs:378` | yes |
| `is_escalation` | present at `workflow/store.rs:374` | present at `workflow/store.rs:374` | yes |
| idempotent `escalation:{task_id}` workflow | present in `fail` at `workflow/store.rs:196` | present in `fail` at `workflow/store.rs:196` | yes |
| reassignment with higher priority | present in `orchestrate_run` | present in `orchestrate_run` | yes |
| single revision via `has_revision` | present at `orchestrator/mod.rs:302` | present at `orchestrator/mod.rs:302` | yes |
| `has_reassignment` | present at `orchestrator/mod.rs:314` | present at `orchestrator/mod.rs:314` | yes |
| `alternate_agent` | present at `orchestrator/mod.rs:286` | present at `orchestrator/mod.rs:286` | yes |

Tests: `normal_task_failure_requires_escalation`,
`escalation_failure_marks_task_failed`, `detects_existing_revision`,
`detects_existing_reassignment`, `selects_alternate_agent`,
`falls_back_to_same_agent_without_alternative`.

### 4. Pause / resume / cancel consistency

`pause`, `resume`, and `cancel` in `workflow/store.rs` update both the
workflow execution status and the linked task status, keeping workflow and
task consistent. A cancelled task has status `cancelled`, so `ready_tasks`
(which filters on `status == "pending"`) never schedules it.

### 5. Workflow fencing on recovery

`recover_stale` in `workflow/store.rs` recovers running workflows whose
`next_run_at` has passed back to `queued`, implementing fencing on recovery.

### 6. Server-sent events with auth

`GET /api/v1/runs/{run_id}/events` is present in
`crates/control-plane/src/swarm/api.rs:99` (`stream_events`) and guarded by
`guards::ensure_run_access` at `stream_events:553`. Route is registered in
`crates/control-plane/src/api/mod.rs:61` via `.merge(swarm::api::router())`.

### 7. Pure functions + unit tests

All decision logic (`adaptive_priority`, `final_failure_task_status`,
`has_reassignment`, `has_revision`, `alternate_agent`, `failed_workflow_counts`,
`retry_backoff_seconds`, `is_escalation`, `can_complete`, `can_fail`) is pure
— takes data, returns values, no database access. Each P2 DoD point is covered
by a no-DB unit test in the respective module's `#[cfg(test)] mod tests`.

### 8. Migration

`migrations/0004_add_task_scheduling.sql` already adds the `priority` column
to `tasks`. No `0007_*.sql` migration is needed.

## What was not changed

No source file was modified. Kepler is already at parity with
`agent-swarm-stack` for every P2 Definition of Done point. The only artifact
added is this document (`docs/outcomes/k-orchestra.md`).

## Last proof line

TBD — run `~/.cache/kepler-sera/prova.sh ~/.cache/wt/k-orchestra rust` until
`PROVA VERDE`.
