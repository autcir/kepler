# Kepler Roadmap (M0–M3 & K12–K20)

One roadmap, one product: `kepler_ui_good` (canonical Electron + React 19 UI), `kepler` (Rust control plane & engines), and `herdr` (terminal/CLI upstream reference).

## Status Legend

- `VERIFIED`: implemented, integrated, and proven by real automated tests executed on this machine.
- `DONE`: implemented and unit tested.
- `PARTIAL`: implemented and typechecked/tested in isolation, with an open integration or packaging gate.
- `NOT_STARTED`: not yet implemented or executed.

## Consolidation Baseline (M0–M3)

| Phase | Scope | Status | Evidence |
|---|---|---|---|
| **M0** | Forensic audit & ADR 0005/0006 | `VERIFIED` | `M0-forensic-audit.md`, `0005`, `0006` |
| **M1** | `kepler-terminal-engine` (PTY + pipe, ring buffer, resize, kill) | `VERIFIED` | 3 unit tests + `verify-m3.sh` |
| **M2** | `kepler-agent-discovery` (`PATH` scan, `--version` probe, 3-state capability matrix) | `VERIFIED` | 2 unit tests + 6 real CLIs discovered |
| **M3** | `kepler-agent-adapters`, `kepler-agent-runtime`, `agent_sessions`, `agent_session_events`, SSE `Last-Event-ID`, restart recovery, kill switch | `VERIFIED` | 5 runtime tests + 34 control-plane tests + `verify-m3.sh` + Chromium QA on `web/` |

## Consolidation & K12–K20 Roadmap

| Phase | Goal | Priority | Status | Evidence / Open Gate |
|---|---|---|---|---|
| **Phase B** | Electron Rust sidecar (`kepler-api`), `/api/v1/desktop/session`, dual-backend routing in `kepler_ui_good` | P0 | `VERIFIED` | `electron-vite build`, `electron-builder --linux --dir` (`resources/bin/kepler-api`), live Electron launch on `DISPLAY=:0` via `window.yoji.requestCommandCenter` -> Rust sidecar (`KEPLER_PORT=0`) -> PostgreSQL 16 |
| **K12** | `crates/knowledge-engine`: Rust/TS/JS/Python/SQL Tree-sitter AST, `petgraph`, `EXTRACTED` vs `INFERRED`, impact analysis, PostgreSQL (`0009`) | P0 | `VERIFIED` | 2 unit tests + E2E PostgreSQL index/explain/impact |
| **K13** | `crates/skills-engine`: `SKILL.md` parser, SHA-256 provenance, review gates, script sandbox, multi-CLI adapters, `~/.agents/` scan, PostgreSQL (`0010`) | P0 | `VERIFIED` | 2 unit tests + E2E import of 53 `~/.agents/skills` |
| **K14** | CLI Adapters & Herdr transport: capability matrix, process supervision, session recovery, `kepler-cli` | P0 | `VERIFIED` | 3 adapter tests + 6 real CLIs probed + `verify-m3.sh` |
| **K15** | `crates/research-engine`: experiment manifests, baseline/candidate evaluation, keep/discard, hardware budgets, PostgreSQL (`0011`) | P1 | `VERIFIED` | 2 unit tests + E2E PostgreSQL benchmark |
| **K16** | Deep Research workflow: evidence ledger, sources, claims, verification status (`verified`/`unverified`/`conflicting`), PostgreSQL (`0011`) | P1 | `VERIFIED` | Unit test `verifies_deep_research_claims_against_real_sources` + E2E `POST`/`GET /api/v1/research/reports` |
| **K17** | `crates/creative-engine`: design briefs, visual QA gate, provider-agnostic parallax adapter (`NullParallaxProvider`), PostgreSQL (`0011`) | P1 | `VERIFIED` | Unit test + E2E `brief -> 422 before QA -> QA pass -> approved` |
| **K18** | Autonomous Experiment Lab & Automations (`0012`, `0013`): isolated Git worktree rollback, approval gate, `daily-self-evolve` scheduler | P1 | `VERIFIED` | Unit test `runs_experiment_in_isolated_git_worktree_and_rolls_back` + E2E `keep -> 204`, `discard -> 422`, `daily-self-evolve -> triggered` |
| **K19** | Research & Lab Dashboard in `kepler_ui_good`: `RustAgentRuntimePanel` + `RustEngineeringLabPanel` | P1 | `VERIFIED` | `npm run typecheck`, `npm run build`, `electron-vite build`, live Electron IPC test (`/agents/discover`, `/agents/sessions`, `/automations`) against PostgreSQL 16 |
| **K20** | Cross-Repository Knowledge Graph: `/api/v1/knowledge/cross-repo-impact` with tenant isolation | P2 | `VERIFIED` | E2E PostgreSQL cross-repo impact test |
| **GitHub CI & Release** | Push, remote GitHub Actions CI, Electron packaging (`electron-builder`) | P0 | `VERIFIED` | [PR #1](https://github.com/autcir/kepler/pull/1) merged; [PR #3](https://github.com/autcir/kepler/pull/3) restores `cargo fmt` on `main` after PR #2 and makes the postgres job pick a free port, CI green on the self-hosted `soliso-autcir-kepler` runner (run [48365234378](https://github.com/autcir/kepler/actions/runs/48365234378): rust fmt/clippy/54 tests/contract, web pnpm 12 frozen install/typecheck/build, postgres `verify-m3.sh` + `verify-k12-k20.sh` + smoke). `main` protected: those three checks required, one review, no force-push. Electron `electron-vite build` and `electron-builder --linux --dir` exit 0 with `resources/bin/kepler-api`; the AppImage built by `scripts/build-vdo-arch.sh` opens the Command Center, and the desktop app needs `@google/genai` in the runtime list to avoid `MODULE_NOT_FOUND` at startup ([PR #4](https://github.com/autcir/kepler/pull/4)). |

## Notes on the GitHub-hosted runner lock

The GitHub-hosted runners on this account are blocked by a billing lock ("The job was not started because your account is locked due to a billing issue"), so every job in `main` sat unstarted. CI now runs on the self-hosted runner `soliso-autcir-kepler` on soliso:

- Labels: `self-hosted, soliso, autcir, kepler`; systemd unit `kepler-ci-runner.service` (user `autcir`, `MemoryMax=12G`, `CPUQuota=300%`, `Nice=15`).
- Tools already on the host: cargo 1.99, node 26, pnpm 12.26.0 (pinned by the workflow) and 9 in `/usr/bin`, Docker 29, PostgreSQL 18 client.
- Fork guard on every job: a pull request from a fork never runs on this machine, because it would inherit the host's credentials and its docker socket.
- The Postgres job brings its own `postgres:16-alpine` on port 55440, clear of the databases soliso already serves.
