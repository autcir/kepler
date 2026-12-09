# M0 Forensic Audit: Kepler & Herd

- **Date:** 2026-12-09
- **Repositories audited:**
  - `autcir/kepler` (canonical repository, Apache-2.0)
  - `herdrdev/herdr` v0.9.5 (`https://github.com/herdrdev/herdr`, Apache-2.0)

## 1. Kepler Baseline Inventory

Kepler already provides a working Rust-first control plane and PostgreSQL domain model:

| Component | Current State | Location |
|---|---|---|
| Workspace & Build | Rust Edition 2021, MSRV 1.83, `Apache-2.0` | `Cargo.toml`, `Makefile` |
| Control Plane API | Axum 0.8, OpenAPI (`utoipa`), CORS, `/api/v1` | `crates/control-plane/src/api/` |
| Auth & RBAC | Argon2id, SHA-256 session tokens, roles (`owner`, `admin`, `member`, `viewer`) | `crates/control-plane/src/auth.rs` |
| Projects, Runs, Tasks, Evidence | PostgreSQL + SQLx, dependency DAG, append-only events | `crates/control-plane/src/swarm/` |
| Workflows | Durable execution, claims, approvals, stale recovery | `crates/control-plane/src/workflow/` |
| Brain | Decisions, lessons, organization entries with versioning & FTS | `crates/control-plane/src/brain/` |
| Agent Registry | DB table + CRUD + invocation preview (`claude_code`, `codex`) | `crates/control-plane/src/agents/` |
| Orchestrator | Planning & reassignment endpoint | `crates/control-plane/src/orchestrator/` |
| Web Client | React 19 + Vite + TypeScript, hash router, design tokens | `web/src/` |

## 2. Herd (`herdr` v0.9.5) Audit

### License & Attribution

- `herdr` is licensed under **Apache-2.0** (`LICENSE`, `Cargo.toml`).
- Compatible with Kepler (`Apache-2.0`). Any derived code or manifest definitions must preserve copyright/license notices and document modifications.

### Module-by-Module Assessment

| Herd Module | Purpose in Herd | Coupling / Dependencies | Kepler Decision |
|---|---|---|---|
| `src/pty/` (`backend.rs`, `actor.rs`, `fd.rs`) | Unix/Windows PTY spawning, async child wait, fd handling | Lightly coupled; uses `libc` / `portable-pty` | **Adapt pattern** into `crates/terminal-engine` using clean async traits and `portable-pty` / `tokio::process` |
| `src/detect/manifests/*.toml` | 22 agent CLI definitions (Claude, Codex, Gemini, OpenCode, Cursor, Qwen, Antigravity, Aider, etc.) | TOML specs + `manifest.rs` coupled to TUI status | **Extract catalog** into `crates/agent-discovery` and `crates/agent-adapters`, separating binary discovery from verified capability flags |
| `src/agent_resume.rs` | Per-agent native resume command construction | Coupled to Herd session metadata | **Adapt pattern** into `crates/agent-runtime` & `crates/agent-adapters` with explicit `SessionRecovery` vs `ProcessPersistence` |
| `src/api/`, `src/ipc.rs`, `src/protocol/` | Socket IPC and event hub | Coupled to Herd TUI wire format (`bincode` + `wire.rs`) | **Do not copy wire format**; expose Kepler-native `/api/v1` HTTP/SSE + local Unix socket / JSON-RPC |
| `src/pane.rs`, `src/update.rs`, `src/ui/`, `crates/ghostty-vt` | `ratatui` TUI multiplexer and VT surface | Tightly coupled to terminal TUI rendering | **Skip**; Kepler uses React 19 + Tauri 2 + Monaco / xterm-compatible surface |
| `src/worktree.rs` | Git worktree helpers | Coupled to Herd workspace state | **Reference** for `crates/workspace` worktree isolation |
| `src/integration/` | Config file editing for external CLIs | Modifies user global configs | **Reference with strict opt-in**; Kepler must not silently overwrite existing `.agents/` or tool configs |

## 3. Architectural Boundaries & Gaps Closed in M1–M3

1. **No dual database or dual orchestrator:** PostgreSQL (`crates/control-plane`) remains the sole source of truth for projects, runs, tasks, sessions, and evidence (`agent_sessions` + `agent_session_events`).
2. **Single terminal & agent runtime:** `crates/control-plane/src/agents/runtime.rs` delegates directly to `kepler-agent-adapters` and `kepler-agent-runtime` (backed by `kepler-terminal-engine`), with zero duplicate runtime implementations.
3. **Discovery ≠ Capability:** Finding `claude` or `gemini` in `PATH` only proves executable presence. Probing version and checking verified adapter support determines execution capabilities (`supported`, `unsupported`, `unknown` — never assumed `supported`).
4. **Explicit Persistence & Recovery Model:**
   - **Process persistence:** Detached child/PTY lifecycle independent of UI window close.
   - **Session & event persistence:** PostgreSQL `agent_sessions` and `agent_session_events` with sequential IDs supporting SSE `Last-Event-ID` replay.
   - **Agent resume:** Native CLI resume command where supported by the adapter (`ResumeUnsupported` otherwise).
   - **Recovery:** Startup recovery (`recover_orphaned_sessions`) marks interrupted sessions after control-plane restart and records recovery events.
