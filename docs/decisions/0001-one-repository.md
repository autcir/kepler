# 0001: One repository for Kepler

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Two working repositories existed: a Rust control plane with a minimal client, and the real Kepler
interface with a Node BFF and a Convex data layer. Shipping both made every domain change a
two-backend migration.

## Decision

Kepler is one repository with:

- `crates/control-plane` as the only domain backend;
- `web/` as one client of `/api/v1`;
- `migrations/` as the only schema;
- `contracts/openapi.json` as the checked contract;
- `docs/` as the only roadmap and decision record.

The Electron shell returns in a later milestone, on the same API. A second HTTP backend is not
allowed.

## Consequences

- A feature is not complete until its endpoint, store, client and screen exist.
- Old BFF features are rebuilt only when their milestone arrives.
- CI can verify the whole product in one pipeline.
- The repository is the only status document.

See [Ablation 0001](../ablations/0001-two-repositories.md).
