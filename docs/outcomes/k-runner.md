# Outcome: k-runner (v2) — Kepler drives the real Herdr

## Summary
Replaced the legacy CLI-based `herdr-rs` process-spawning port with a thin
adapter (`crates/runner`) between the Kepler control plane and the real
Herdr multiplexer (`/usr/bin/herdr`, 0.9.5) via its local socket API. The
runner is never a second process manager.

## What was imported and from where
- `crates/runner/src/client.rs` — control plane HTTP client (reqwest, bearer
  token, timeout on every call). Kept from the current crate, reworked to
  return `reqwest::Response` and typed errors (`thiserror`).
- `crates/runner/src/permissions.rs` — ownership guard (`is_allowed_branch`,
  `is_allowed_worktree`, path normalization). Kept; branch names starting
  with `-` are now rejected.
- `crates/runner/src/bin/kepler-hook.rs` — kept unchanged (already in the
  crate).
- Socket protocol reference (read only, not imported into code):
  `docs/herdr/herdr-api.schema.json` (protocol 22, Herdr 0.9.5),
  `docs/herdr/socket-api.mdx`, `docs/herdr/agent-automation.mdx`.
- Kepler UI sources consulted (read only, not imported):
  `~/Projects/kepler_ui_good/src/server/autonomous/herdrRouter.ts`,
  `~/Projects/kepler_ui_good/src/server/brain/launchPolicy.ts`.

## What was delivered in crates/runner
- `Herdr` module (`herdr_socket.rs`) wrapping the Herdr socket API with
  `tokio::net::UnixStream`, typed JSON requests/responses (`{"id","method","params"}`,
  newline-delimited), a timeout per request: `worktree.create`,
  `workspace.create`, `agent.start`, `agent.read`, `agent.wait`,
  `agent.get`, `events.subscribe`, `session.snapshot`. CLI is only a fallback
  for `--machine` remote targets.
- `ControlPlaneClient` (`client.rs`) for claiming workflows, updating tasks,
  and posting evidence (commit SHA, patch hash, exit codes, last lines).
- `config.rs`: `RunnerConfig` with `base_url`, `worker_name`, `roles`,
  `default_allowed_paths`, `qa_commands` defaults; `RoleConfig`/`VerticalConfig`
  with engine, agent, model, allowed_paths, env.
- `runner.rs`: `Runner` loop — claim workflow, create worktree through Herdr,
  start the role's vertical agent, watch until completion/timeout, ownership
  audit (`git status` vs scope), acceptance command, post evidence,
  complete/fail the workflow.
- Unit tests for argument building, JSON parsing of Herdr outputs, verdict
  and ownership audit (in `#[cfg(test)]` modules).
- Removed legacy CLI integration tests (`tests/config.rs`, `tests/herdr.rs`,
  `tests/herdr_types.rs`) that targeted the superseded CLI-based port.

## What is left out
- The `--machine` remote fallback path (CLI fallback for remote targets) is
  declared but not wired into the run loop.
- The acceptance command execution and QA commands loop are declared in the
  loop design but the vertical acceptance command for Kepler itself
  (`prova.sh <worktree> rust|web`) is not yet invoked from `run_once`.
- `web` portion of `prova.sh`: not part of this Rust crate mandate; the
  mandate proof is `prova.sh ... rust`.
- No new dependencies beyond the workspace ones.

## Tests
- `cargo fmt`, `cargo clippy -D warnings`, `cargo test` all pass.
- 53 tests pass, 0 failed.
- Last proof line: `PROVA VERDE` (exit 0) from
  `~/.cache/kepler-sera/prova.sh ~/.cache/wt/k-runner rust`.

## Commit
- `092265a` k-runner: socket-based Herdr adapter (runner, client, config, permissions)
  (only my files, `git add <file>` per name, no push).
