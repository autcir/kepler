# API Compatibility Matrix (`kepler_ui_good` ↔ `kepler` Rust Control Plane)

> Kept as history. `kepler_ui_good` was archived on 2026-12-10; the UI it described lives in
> `desktop/` and its routes now point at the Rust control plane.

This matrix maps routes used by `kepler_ui_good/src/renderer/src/command-center/apiClient.ts` to their current Express handler (`src/server/`) and target Rust handler (`crates/control-plane`).

| Route | Method | Auth / Tenant Scope | Streaming | Current Handler (`kepler_ui_good`) | Target Rust Handler (`kepler`) | Migration Status |
|---|---|---|---|---|---|---|
| `/api/v1/desktop/session` | `POST` | Desktop loopback credential (`x-kepler-desktop-credential`) | No | `commandCenterWorker.ts` | `api::auth::desktop_session` | Target Phase B |
| `/api/v1/auth/login` | `POST` | Public | No | `server/api.ts` | `api::auth::login` | Compatible (Rust ready) |
| `/api/v1/auth/logout` | `POST` | Bearer token | No | `server/api.ts` | `api::auth::logout` | Compatible (Rust ready) |
| `/api/v1/auth/me` | `GET` | Bearer token | No | `server/api.ts` | `api::auth::me` | Compatible (Rust ready) |
| `/api/v1/projects` | `GET`, `POST` | Bearer + Org + RBAC (`viewer` denied `POST`) | No | `server/api.ts` | `api::projects` | Compatible (Rust ready) |
| `/api/v1/runs` | `GET`, `POST` | Bearer + Org | No | `server/api.ts` | `swarm::api` | Compatible (Rust ready) |
| `/api/v1/agents` | `GET`, `POST` | Bearer + Org + RBAC | No | `server/api.ts` | `agents::api` | Compatible (Rust ready) |
| `/api/v1/agents/discover` | `GET` | Bearer | No | `autonomous/herdr` | `agents::api::discover_agents` | **Rust Ready (M2)** |
| `/api/v1/agents/sessions` | `GET`, `POST` | Bearer + Org + RBAC | No | `integrations/herdr.ts` | `agents::api` | **Rust Ready (M3)** |
| `/api/v1/agents/sessions/{id}` | `GET`, `DELETE` | Bearer + Org | No | `integrations/herdr.ts` | `agents::api` | **Rust Ready (M3)** |
| `/api/v1/agents/sessions/{id}/stream` | `GET` | Bearer + Org | **SSE (`Last-Event-ID`)** | `integrations/herdrEvents.ts` | `agents::api::stream_session_output` | **Rust Ready (M3)** |
| `/api/v1/agents/sessions/kill-switch` | `POST` | Bearer + Org + RBAC | No | — | `agents::api::kill_switch_sessions` | **Rust Ready (M3)** |
| `/api/v1/knowledge/*` | `GET`, `POST` | Bearer + Org + RBAC | No | `server/intelligence/` | `knowledge::api` | Target K12 / K20 |
| `/api/v1/skills/*` | `GET`, `POST`, `PATCH` | Bearer + Org + RBAC | No | `governor/skillsCatalog.ts` | `skills::api` | Target K13 |
| `/api/v1/research/*` | `GET`, `POST` | Bearer + Org + RBAC | SSE | `autonomous/` | `research::api` | Target K15 / K16 / K18 |
| `/api/v1/creative/*` | `GET`, `POST` | Bearer + Org + RBAC | No | — | `creative::api` | Target K17 |
| `/api/v1/overview`, `/api/v1/brain/*`, `/api/v1/governor/*` | `GET`, `POST` | Bearer + Org | No | `server/api.ts` | Express BFF fallback during migration | Fallback preserved |
