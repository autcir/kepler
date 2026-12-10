# Ablation 0001: two repositories, one product

> Kept as history. The split ended on 2026-12-10: there is one repository, `kepler`, with the
> desktop UI in `desktop/`; `kepler_ui_good` is archived.

Kepler was assembled from two working repositories:

- **agent-swarm-stack** — Rust/Axum control plane, SQLx/PostgreSQL, OpenAPI, a minimal Next.js
  client and a Herdr worker prototype.
- **kepler_ui_good** — the real Kepler interface: Electron and web, React, a large Express BFF, a
  Convex data layer and the product's visual language.

Copying both into one tree would have produced two backends, two sources of truth and two product
narratives. This record lists what survived, what was removed and why.

## Method

For each capability we asked three questions:

1. Does it own domain state?
2. Does the product still have a working vertical if it is removed?
3. Can it be rebuilt against the Rust contract without losing user-visible behaviour?

A capability survived only if it was the single owner of something the product needs, or if it was
the best expression of the product's interface.

## Inventory

| Measure | agent-swarm-stack | kepler_ui_good |
|---|---|---|
| Rust control plane | 6,308 lines, 34 unit tests | none on `main` |
| Domain HTTP endpoints | 37 OpenAPI paths | 245 client methods through the BFF |
| Web surface | 3 basic Next.js pages | 345 renderer source files |
| Styling | Tailwind, minimal | 7,070-line command center stylesheet, 12 themes |
| Data layer | PostgreSQL | SQLite store plus Convex |
| Desktop shell | none | Electron main, preload and packaging |
| Integrations | Herdr prototype | Herdr, GitHub, Docker, MCP, browser QA |

## Survived

| Capability | Source | Why it survived | Destination |
|---|---|---|---|
| Axum API and SQLx stores | agent-swarm-stack | The only complete domain implementation | `crates/control-plane` |
| PostgreSQL schema | agent-swarm-stack | Runs, tasks, evidence, brain and workflows already modelled | `migrations/` |
| Auth, RBAC, tenancy | agent-swarm-stack | Real organizations and scoped queries | `src/auth.rs`, guards |
| OpenAPI generation | agent-swarm-stack | Contract discipline without a second schema | `contracts/openapi.json` |
| Orchestrator and workflow state machine | agent-swarm-stack | Durable work, not chat history | `src/orchestrator`, `src/workflow` |
| Kepler brand and palette | kepler_ui_good | Gold-on-navy is the product's identity | `web/src/assets`, `--cc-*` tokens |
| Typography and spacing scale | kepler_ui_good | Tested, accessible rhythm | `web/src/styles/tokens.css` |
| Product vocabulary | kepler_ui_good | Projects, runs, board, brain, evidence | UI and roadmap |
| Command center layout | kepler_ui_good | Sidebar, top bar and dense workspace | Rebuilt, not copied |
| Security model document | kepler_ui_good | Clear trust boundaries | `SECURITY.md` |

## Removed

| Removed | Source | Reason | Replacement |
|---|---|---|---|
| Convex as source of truth | kepler_ui_good | A second database and a second domain model | PostgreSQL through the Rust API |
| Express BFF (245 methods) | kepler_ui_good | A second backend, impossible to keep in sync | Rust endpoints, rebuilt one vertical at a time |
| SQLite command-center store | kepler_ui_good | Local state that competes with PostgreSQL | Control plane stores |
| Next.js client | agent-swarm-stack | Placeholder UI, not the product | New React workspace on the Rust contract |
| `feat/swarm-browser-rust` skeleton | kepler_ui_good | Duplicated orchestration with no persistence | Existing `swarm` and `workflow` modules |
| Electron packaging on day zero | kepler_ui_good | Slows the first vertical; needs a stable web build first | M6 in the roadmap |
| 7,070-line stylesheet as-is | kepler_ui_good | Coupled to the BFF and the old shell | Tokens and a small, owned stylesheet |
| 12 themes on day zero | kepler_ui_good | Maintenance cost before the product has one screen | Dark and light; more themes later |

## What was rebuilt, not copied

The web client is new code. It uses the Kepler palette, typography, spacing, brand and interaction
language, but it talks only to `/api/v1`. It has no Convex client, no Express calls and no knowledge
of the old store.

The first vertical covers:

- register and login;
- session restore and sign out;
- project list and creation;
- project view, run creation and run list;
- run board with task creation, dependencies and status columns;
- dark and light themes;
- responsive layout down to 390 px.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| The old UI has capabilities the new one does not | The roadmap is ordered by user value; each milestone adds a screen and its endpoint |
| The old BFF encoded integration behaviour | Integrations return through the control plane or the desktop main process, never a hidden server |
| Two products in the same repository | Ownership map: Rust owns domain state, the web client owns presentation |
| Loss of Electron security work | The Electron shell is a later milestone, built on the same API and the existing security notes |
| Contract drift | Generated OpenAPI, CI diff and a typed client |
| A large initial commit hides defects | The first commit is a working vertical with tests; later work lands one milestone at a time |

## Result

One repository, one backend, one database. The UI is rebuilt on the contract, and the best parts of
the old interface survive as design language rather than as a second architecture.
