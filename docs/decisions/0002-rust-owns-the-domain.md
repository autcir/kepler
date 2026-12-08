# 0002: Rust owns the domain

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The old interface relied on an Express BFF with roughly 245 client methods and a Convex layer. The
Rust control plane already modelled projects, runs, tasks, evidence, workflows, agents and the
organization brain with PostgreSQL, RBAC and OpenAPI.

## Decision

The Rust control plane owns domain state and business rules. The web client owns presentation only.
System capabilities that need local access (PTY, files, Docker, browser) belong to the desktop main
process, never to a hidden server.

The API is versioned under `/api/v1`. The OpenAPI document is generated from the handlers and
checked in CI.

## Consequences

- No second database and no second domain model.
- The client cannot compute authoritative state locally.
- New UI surfaces require an endpoint first.
- Desktop features must expose a narrow IPC allowlist rather than an HTTP backend.
