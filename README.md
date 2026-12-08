# Kepler

Kepler is an open-source command center for engineering with autonomous agents. A Rust control
plane owns projects, runs, task graphs, evidence and the organization brain. A React workspace puts
that data in front of the people who review the work.

> **Status: day-zero foundation.** Authentication, projects, runs and the task board work end to
> end against PostgreSQL. The Brain, workflows and agent execution are exposed by the API and land
> in the UI through the [roadmap](ROADMAP.md).

## Why Kepler

Agent tools usually optimise for a single chat. Kepler optimises for the work around it: which
project, which run, which task, which agent, which evidence. The API is the source of truth. The UI
is one client of that API, not a second backend.

- **Rust-first.** One control plane in Axum, SQLx and PostgreSQL. No Node domain server.
- **Contract-driven.** The OpenAPI document is generated from the Rust handlers and checked in CI.
- **Multi-tenant by design.** Users belong to organizations; every project query is scoped.
- **Evidence over claims.** Tasks, runs and evidence are durable records, not chat messages.
- **Local-first.** Docker Compose runs the database, API and web client on one machine.

## Architecture

```text
Browser
  │
  ├── React + Vite client (web/)
  │        │
  │        └── /api/v1/*  (same origin in Docker, Vite proxy in development)
  │
  └── Kepler control plane (crates/control-plane)
           │
           ├── Axum HTTP API + bearer sessions + RBAC
           ├── SQLx stores and migrations
           └── PostgreSQL 16
```

The web container is nginx: it serves the built SPA and proxies `/api/` to the API container. The
same build works behind any reverse proxy. There is no hidden Node backend.

## What works today

| Area | State |
|---|---|
| Register, login, logout, current user | Live |
| Organizations, memberships and roles | Live |
| Projects: list, create, tenant scoping | Live |
| Runs: create, list, read, task creation | Live |
| Task board: pending, running, blocked, done | Live |
| Project tree with agents and event counts | Live |
| Brain: decisions, lessons, organization entries | API ready, UI next |
| Workflows: claim, complete, fail, pause, approve | API ready, UI next |
| OpenAPI contract and smoke test | Live |
| Agent registry and invocation preview | API ready, worker runtime next |

## Quick start

Requirements: Docker with Compose. Nothing else.

```bash
cp .env.example .env
docker compose up --build
```

Open <http://localhost:3000> and create the first account. The database is published on
`127.0.0.1:5433` by default so it does not collide with another local PostgreSQL.

## Local development

Requirements:

- Rust 1.83 or newer
- Node.js 22 or newer
- pnpm 12
- Docker, for PostgreSQL

```bash
cp .env.example .env
docker compose up -d db

export DATABASE_URL=postgres://kepler:kepler@127.0.0.1:5433/kepler
make api          # terminal 1: http://127.0.0.1:8080
make web          # terminal 2: http://localhost:3000
```

Vite proxies `/api` and `/health` to the API, so the browser uses one origin in development too.

Useful targets:

```bash
make contract       # regenerate contracts/openapi.json
make contract-check # fail when the checked-in contract is stale
make check          # format, clippy, tests, typecheck, build, contract drift
make smoke          # API smoke test against a running server
```

## Repository layout

```text
crates/control-plane/   Axum API, domain stores, migrations and OpenAPI export
web/                    React 19 + Vite workspace and Kepler design tokens
contracts/              Generated OpenAPI document
migrations/             PostgreSQL schema, owned by the control plane
docs/                   Architecture, decisions and the ablation record
scripts/                Smoke test and repository automation
```

## Quality gates

Every change must pass:

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
pnpm typecheck
pnpm build
make contract-check
```

The API smoke test runs against a real PostgreSQL in CI: register, create a project, create a run,
add a task and read the project tree.

## Documentation

- [Roadmap](ROADMAP.md)
- [Architecture](ARCHITECTURE.md)
- [API conventions](docs/architecture/API.md)
- [Two-repository ablation](docs/ablations/0001-two-repositories.md)
- [Decision records](docs/decisions/)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)

## License

Apache-2.0. See [LICENSE](LICENSE).
