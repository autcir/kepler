# Kepler roadmap

One roadmap, one product. Every milestone ships a vertical slice: API contract, persistence, web
surface, automated check and a real browser proof. A capability is not "in progress" until its
endpoint and its screen exist.

## Product principles

1. **Rust owns the domain.** The control plane is the source of truth. The web client cannot invent
   state.
2. **One vertical at a time.** Contract, store, handler, client, screen, test. Then the next one.
3. **Evidence is part of the model.** Runs produce commands, exit codes and artifacts, not prose.
4. **No second backend.** System capabilities belong in the control plane or in the desktop main
   process. Never in a hidden Node server.
5. **Boring operations.** One binary, one database, one static web build, Docker Compose.
6. **Open by default.** English code and documentation, Apache-2.0, reproducible local setup.

## Release gates

A release candidate is blocked when any of these is false:

- `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings` and
  `cargo test --workspace` pass.
- `pnpm typecheck` and `pnpm build` pass.
- `contracts/openapi.json` matches the Rust handlers.
- The API smoke test passes against a clean PostgreSQL.
- Every new screen has a browser test on desktop and mobile with zero console errors.
- No uncommitted generated files and no secrets in the tree.
- The README install path works on a clean machine.

## M0 - Foundation

**State: complete.**

- Monorepo with a Rust workspace, Vite workspace and Docker Compose.
- PostgreSQL schema with organizations, memberships, projects, runs, tasks, memories, evidence,
  workflows, decisions, lessons and organization entries.
- Versioned `/api/v1` surface, CORS allowlist, health endpoint.
- OpenAPI generated from handlers and checked in CI.
- CI for Rust, web and an end-to-end API smoke test.
- Apache-2.0 license and English documentation.

**Proof:** clean database, new account, project, run, task, tree; CI green.

## M1 - Auth and projects

**State: complete for the first slice.**

- Register, login, logout and session validation with bearer tokens.
- Roles: owner, admin, member, viewer. Project creation is denied to viewers.
- Tenant scoping on every project query.
- Web auth screen, session restore, project list, project creation, project view.
- Run creation and run list inside a project.

**Next hardening:**

- HttpOnly, Secure, SameSite session cookies for the web, with CSRF protection.
- Session rotation and revocation list.
- Login rate limiting and audit events.

**Acceptance:** the browser flow covers register, login, create project, create run, reload and
logout; unauthorized requests return 401; a viewer cannot create a project.

## M2 - Run board and evidence

**State: board shipped; evidence view next.**

- Task board grouped by pending, running, blocked and done.
- Task creation with agent, title and acceptance criteria.
- Dependencies rendered on each task.
- Evidence records already stored by the API.

**Next:**

- Task detail drawer with dependencies, attempts and result summary.
- Evidence timeline with commit SHA, commands, exit codes, test report and artifact link.
- Live updates over server-sent events with cookie auth.
- Task reassignment and priority controls.

**Acceptance:** a task can move from pending to running to done, and the evidence it produces is
visible without reading the database.

## M3 - Organization Brain

**State: API ready, UI next.**

- Decisions: draft, accepted and superseded, with author and scope.
- Lessons: one durable rule per record, with source link.
- Organization entries: canonical context searchable across projects.
- Full-text search included.

**Next:**

- Brain view with search, filters and record detail.
- Authoring forms for decisions, lessons and organization entries.
- Acceptance flow: draft to accepted, with a visible history.
- A run can attach the decisions and lessons that constrained it.

**Acceptance:** create a decision, accept it, search for it, attach it to a run, and find it from a
second project.

## M4 - Workflows and approvals

**State: API ready, UI next.**

- Durable workflow executions with claim, complete, fail, pause, resume, approve and cancel.
- Stale claim recovery.
- Run links and revision tracking.

**Next:**

- Workflow list and detail with state history.
- Approval inbox with explicit approve and reject actions.
- Recovery view for stale claims.
- A workflow can be started by a run and blocks the run until approved.

**Acceptance:** an approval flow is exercised until the approval is received and the run continues.

## M5 - Agents and execution

**State: registry and preview API ready; worker runtime next.**

- Agent registry: name, runtime, model, system prompt, tools and status.
- Invocation preview without execution.

**Next:**

- Worker process with isolated Git worktrees and ownership checks.
- Invocation records with duration, token usage, exit status and logs.
- Kill switch and per-organization concurrency limits.
- The web view shows live agent output for a task.

**Acceptance:** one task is executed by a worker on a scratch repository, produces evidence, and the
run stops when the kill switch is used.

## M6 - Knowledge, editor and desktop

**State: not started.**

- Repository index and code search.
- In-browser editor for workspace files, with explicit save and conflict detection.
- Desktop shell for local PTY, files, Docker and the browser agent.
- GitHub integration through a server-side token or GitHub App.
- MCP catalog and tool permissions.

**Acceptance:** the desktop app opens a repository, runs a terminal command and shows the result in
the same project without a second backend.

## M7 - 1.0

**State: not started.**

- Installer for Linux and macOS.
- Upgrade path for the database schema.
- Backup and restore commands.
- Public documentation site and changelog.
- Security review of the auth and artifact paths.
- A tagged release with signed artifacts.

**Acceptance:** a new person installs Kepler, connects a repository, runs a task and exports the
evidence, following only the README.

## Non-goals

- Hosting a public multi-tenant SaaS in the first release.
- A general-purpose chat product.
- Running untrusted agent code inside the web browser.
- Supporting a second database before PostgreSQL stops being sufficient.

## Tracking

The roadmap is the only status document. Architecture decisions live in `docs/decisions/`, the
capability comparison that produced this repo in `docs/ablations/0001-two-repositories.md`.
