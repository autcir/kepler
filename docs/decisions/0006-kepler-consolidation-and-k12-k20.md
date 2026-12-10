# 0006: Kepler Consolidation, Electron Sidecar, and K12–K20 Architecture

- **Status:** Accepted (repository ownership superseded by 0001)
- **Date:** 2026-12-09

> **One repository.** The split ended on 2026-12-10. The desktop UI lives in `desktop/` of this
> repository, `kepler_ui_good` is archived, and every later point that gives it ownership of the UI
> is read as `desktop/`. See [0001](0001-one-repository.md).

## Context

Kepler was assembled from three origin repositories into one product, then collapsed into a single
repository:
1. `kepler_ui_good`: canonical Electron + React 19 + TypeScript Command Center UI, now `desktop/`. Archived on 2026-12-10.
2. `kepler`: Rust control plane, PostgreSQL persistence, and M0–M3 universal agent runtime. The only active repository.
3. `herdr` (Apache-2.0): upstream terminal/PTY and multi-CLI runtime reference.

Additionally, Kepler selectively integrates capabilities from four external references:
- `Graphify-Labs/graphify` (Apache-2.0) → `crates/knowledge-engine` (Rust-native AST + `petgraph` + PostgreSQL, zero Python runtime dependency).
- `addyosmani/agent-skills` (MIT) → `crates/skills-engine` (manifest, provenance, permissions, multi-CLI adapters).
- `karpathy/autoresearch` (MIT) → `crates/research-engine` (baseline/candidate experiments, budgets, keep/discard).
- `google-gemini/demolab` (Apache-2.0) → `crates/creative-engine` & deep research workflows.

## Decision (15 Architectural Commitments)

1. **Repository Ownership:** Kepler is one repository. The desktop UI lives in `desktop/`, the Rust backend in `crates/`, the web client in `web/`, and PostgreSQL migrations in `migrations/`. `herdr` is an upstream reference/adapter source, never a second orchestrator.
2. **Electron ↔ Rust Boundaries:** Electron main process manages windows, OS notifications, authorized filesystem dialogs, preload IPC (`command-center:request`), and the Rust sidecar lifecycle. Rust manages domain state, PostgreSQL, CLI discovery, PTY/process execution, knowledge graph, skills, research, and verification.
3. **API Route Ownership:** Routes migrate incrementally from `commandCenterWorker.js` (Express BFF) to `kepler-api` (Axum). `commandCenterApi.ts` routes migrated `/api/v1/*` paths to the Rust sidecar and keeps Express as fallback for unmigrated routes until parity is verified.
4. **`/api/v1` Contract:** Typed Rust structs with `#[utoipa::path]` annotations generate `contracts/openapi.json`, enforced by `make contract-check`.
5. **SSE & Event Ordering:** `agent_session_events` and `events` use monotonic `BIGSERIAL` IDs. SSE endpoints support `Last-Event-ID` replay from PostgreSQL before chaining live broadcast streams.
6. **PostgreSQL as Canonical Store:** PostgreSQL 16 is the authoritative database for organizations, projects, runs, tasks, agent registrations, agent sessions, session events, knowledge graphs, skills, and research experiments.
7. **SQLite / JSON Migration Strategy:** The former `kepler_ui_good` SQLite WAL / JSON store (`command-center.json`), kept in archived history, remains a read-only import source with backup and integrity checks before cutover; never delete legacy data before verification.
8. **Convex Features:** Convex is not part of Kepler. The old Convex code stays only in the archived `kepler_ui_good` history; no new feature depends on it.
9. **Agent Runtime & Orchestration Ownership:** `kepler-agent-runtime` + `kepler-agent-adapters` + `kepler-terminal-engine` are the sole execution engine. `control-plane/src/agents/runtime.rs` delegates to `kepler-agent-adapters` with zero duplicate runtime implementations.
10. **Herdr Integration:** Terminal/PTY patterns and 22 agent manifest profiles are integrated via `kepler-terminal-engine` and `kepler-agent-discovery` with Apache-2.0 attribution; no dual session DB.
11. **Local Auth & Sidecar Security:** `kepler-api` binds strictly to loopback (`127.0.0.1`) on an OS-assigned or configured port, protected by a per-launch `x-kepler-desktop-credential` header for `/api/v1/desktop/session` and bearer session tokens for all API calls. Secrets are never logged or leaked to child processes (`sanitize_secrets = true`).
12. **Migration Compatibility:** Electron `commandCenterApi.ts` supports dual-backend routing (Rust sidecar for migrated `/api/v1/agents/*`, `/api/v1/knowledge/*`, `/api/v1/skills/*`, `/api/v1/research/*`, `/api/v1/creative/*` routes; Express fallback for legacy routes).
13. **Rollback:** Disabling `KEPLER_USE_RUST_SIDECAR` or keeping `commandCenterWorker.js` active reverts desktop routing to the Express BFF without data loss. Database migrations are forward-numbered (`0001`..`0012+`) and tested on clean PostgreSQL.
14. **External Dependency Policy:** External repositories are never vendored wholesale with Python runtimes; licenses (`Apache-2.0`, `MIT`) are verified from source `LICENSE` files and recorded with provenance.
15. **Testing & Release Strategy:** Every phase requires `make check` (`fmt`, `clippy -D warnings`, `cargo test --workspace`, `tsc`, `vite build`, `contract-check`), real PostgreSQL integration checks, headless Chromium verification (desktop & 390px mobile), and `gitleaks`.

## Consequences

- No duplicate React agent UI is built; new capabilities (`Knowledge Graph`, `Skills`, `Research Lab`, `Creative Studio`) integrate into `desktop/` using its existing `DESIGN.md` tokens and components.
- All K12–K20 engines live as focused Rust crates in `kepler/crates/` backed by PostgreSQL migrations and OpenAPI contracts.
- How a CLI is launched, and where an API key lives, is [0008](0008-cli-launch-profiles.md): a launch profile, never a provider in the runtime.
