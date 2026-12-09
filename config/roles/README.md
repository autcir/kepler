# Role prompts

One file per vertical. A role prompt states ownership, prohibitions and rules. It
says nothing about which CLI or model runs the agent; that is the engine's job
(see `config/verticals/README.md`).

Adapted from the `agent-swarm-stack` predecessor:

- `backend-rust.md` -> `rust-backend.md` (paths moved to `crates/`, `migrations/`).
- `frontend-app.md` and `frontend-ui.md` -> `typescript-web.md` (merged; the split
  between app state and presentational components is kept as rules, not as two
  agents).
- `qa.md` -> `qa-e2e.md`.
- `contract-owner.md` -> `contract-owner.md`.
- `leader.md` is intentionally not ported: orchestration is Kepler's job, not a
  role prompt.
- `security-review.md` and `docs.md` are new for this repository.

Engine-neutrality rules for every role file:

- No CLI names, flags, hook paths or vendor-specific settings.
- Paths are repository-relative and match the `scope` in `config/verticals/`.
- `Never delete files` stays: deletion is the operator's call, never the agent's.
