# Outcome: E10, the first real dispatch

Date: 2026-12-11. Base: `main` at `879f119` plus branch `lavoro/e10-cli-stdin`.
Purpose: replace the fake-worker coverage of the orchestrator path with one run of a real CLI, as
ablation 0002 asks.

## What was run

A disposable Git repository in `~/.cache/e10/repo2`, indexed as a Kepler project, one order, one
task. The order was:

```
---
model: opencode/opencode/nemotron-3.5-lightning-free
kind: file
files:
  - e10-run9.txt
read:
  - README.txt
verify: test -f e10-run9.txt && grep -qx hello e10-run9.txt
---

GOAL: Create e10-run9.txt with exactly the word hello.

1. Create `e10-run9.txt` containing exactly `hello`.
2. Keep `e10-run9.txt` to the single line `hello`.

CHECK:
- e10-run9.txt exists.
- e10-run9.txt contains exactly hello.
```

The API ran with `KEPLER_REVIEW_MODEL=claude/sonnet`, so the review used a different CLI from the
worker.

## What went wrong first

The fake-worker tests could not see either defect.

1. **Open stdin.** `opencode run` and `codex exec` read stdin until EOF before they start. The
   runtime spawned them with `Stdio::piped()` and kept the write end open, so the worker wrote
   nothing. After `silence_secs = 120` the watchdog terminated it and the task failed with
   "the worker was silent and the model chain is exhausted".
2. **Branch collision.** A previous run had left `work/task-<name>` behind. The next run failed on
   `git worktree add -b work/task-<name>` before the worker started.

The order model line had a third trap, not a defect: OpenCode needs the provider inside the model
id, so the line is `opencode/opencode/<model>`. The first segment selects the runtime; the rest is
passed to `opencode run -m` unchanged.

## Fixes on the branch

- `ExecutionPolicy.close_stdin` (default false). True for swarm workers, automations and
  `kepler agents run --prompt`; false for an interactive session, whose input comes from the UI.
- `TerminalSpawnConfig.close_stdin`: with true, the pipe session spawns with `Stdio::null()`.
- Branch names are scoped to the run: `work/<run>/task-<name>` and `review/<run>/review-<name>`.
  A rerun of the same order no longer collides with the previous branch.
- New tests: a `cat` under the closed-stdin policy must end, a pipe session with a closed stdin
  must finish without input, and the branch prefix must include the short run id.

## Result

Run `fff14ee3-5cd5-4c61-b228-d6d44a43961c`, task
`79ca52ac-6ddb-4257-9d55-531287be36b0`:

| Field | Value |
|---|---|
| Worker | `opencode/opencode/nemotron-3.5-lightning-free` |
| Worker exit code | 0 |
| Commit | `d0d1e6631ed46b4c88c69cdc5fab14af712fed28` |
| Evidence command | `test -f e10-run9.txt && grep -qx hello e10-run9.txt` |
| Evidence exit code | 0 |
| Evidence passed | true |
| Reviewer | `claude_code/sonnet` |
| Review verdict | `ok` |
| Task status | `done` |
| Run status | `done` |
| Cost | unknown (`config/prices.yaml` is empty) |

The file in the task worktree contains `hello`. The review ran read-only on its own branch and
returned `OK`.

## How to repeat it

1. Start PostgreSQL and the control plane: `DATABASE_URL=... cargo run -p kepler-control-plane --bin kepler-api`.
2. Register an owner, create a project, index a local repository (`POST /api/v1/knowledge/index`).
3. Create a run (`POST /api/v1/runs`).
4. Validate the order (`POST /api/v1/runs/{id}/orders/validate`): `valid` must be true.
5. Dispatch it (`POST /api/v1/runs/{id}/dispatch`).
6. Read the task (`GET /api/v1/tasks/{id}`), its evidence and its reviews. `done` requires passing
   evidence and the latest review `ok`.

Set `KEPLER_REVIEW_MODEL` to a CLI different from the worker's. An order with a wrong model line is
refused by the validator before any worker starts.

## What this does not prove

- E1-E6 and E9 still have no measurement. This outcome covers E10 only.
- A model whose price has no row in `config/prices.yaml` reports an unknown cost, never zero; the
  floor cannot block it.
- The worktree and branch of the run are left in place (`cleanup_worktrees` is false); clean them
  by hand or set the flag.
