# 0005: Autonomous Engineering Environment Architecture

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

Kepler is evolving from a control-plane API with a task board into an **Autonomous Engineering Environment (AEE)**. We evaluated `herdr` (Apache-2.0) for terminal/PTY and multi-CLI agent handling, alongside observable agentic IDE patterns (command center, planning/artifacts, task graphs, independent verification, custom agents).

## Decision

1. **`autcir/kepler` remains the canonical repository.** Authentication, tenancy, PostgreSQL persistence, workflows, and brain remain in `crates/control-plane`.
2. **Herd is a technical upstream, not a merged fork.** Useful runtime patterns and agent manifest metadata are extracted into dedicated Kepler crates (`terminal-engine`, `agent-discovery`, `agent-runtime`, `agent-adapters`) with Apache-2.0 attribution and no dual orchestrator or dual database.
3. **Universal Agent Runtime (M1–M3 before IDE):**
   - `kepler-terminal-engine`: PTY and pipe process execution, ring-buffered output, resize, signal/kill, and broadcast streaming.
   - `kepler-agent-discovery`: `PATH` scanning, version probing, and strict separation between executable presence and verified capabilities.
   - `kepler-agent-adapters`: Three-tier adapter model: native adapters (Claude Code, Codex, Gemini CLI, OpenCode, Qwen Code, Cursor, Aider, Antigravity), protocol adapters (structured JSON/event streams), and a universal `GenericCliAdapter` fallback.
   - `kepler-agent-runtime`: Unified Execution Protocol (`spawn`, `send_input`, `stream_output`, `interrupt`, `resume`, `observe`, `terminate`) with explicit execution policies (working directory confinement, env sanitization, timeouts, cancellation).
4. **Explicit Persistence & Security:**
   - Process persistence, PostgreSQL session persistence (`agent_sessions`), native CLI resume, and crash recovery are tracked as distinct states.
   - Agents never self-certify completion; independent verification and release gates remain enforced by the control plane.

## Consequences

- `agent_registrations` expands beyond `claude_code` and `codex` to support all native adapters and `generic_cli`.
- New crates are added incrementally to the Cargo workspace only when they have clear boundaries and dedicated tests.
- Desktop (Tauri 2) and full IDE views (M4+) build on top of the verified M1–M3 runtime contract.
