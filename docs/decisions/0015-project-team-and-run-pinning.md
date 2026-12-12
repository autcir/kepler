# 0015: A project owns a team, and a run pins a team version

- **Status:** Accepted
- **Date:** 2026-12-12
- **Source:** the owner's model and the target document `docs/architecture/orchestrator-target.md`

## Context

The owner manages teams, not agents: each project has its team, and the Orchestrator in the chat
composes it, assigns the work and reads the result. The code does not have that unit. There are zero
occurrences of `team` in `crates/` and `migrations/`; `Project` carries only id, organization and name
(`domain.rs:7`); the desktop `Team` is an organization-level group of humans (`shared/commandCenter.ts:37`),
seeded once and never rendered. The only project-to-team link is a fixture in
`workspaceLayout.test.ts:91`.

The dispatch path ignores the agent registry. An `Order` names `runtime/model` (`orders.rs:29`) and
`launch_for_order` turns that string into a process (`dispatch.rs:64`). The reviewer is
`KEPLER_REVIEW_MODEL`, one value for the process (`dispatch.rs:224`). The agent rows exist for the API
only.

The owner's target document adds the missing piece and one thing the first draft of the diagram did not
have: a team **version**, pinned by the run. That is the part worth keeping: a roster that changes
between two runs must not change what a finished run used.

## Decision

1. `agent_registrations` is the organization's pool. Runtime, command, tools and model live there. The
   `project_id` column is not used by dispatch and is not the link between an agent and a project.
2. `project_teams` belongs to a project, one per project, created with the project. It points at
   `current_version`.
3. `team_versions` is immutable. Any change to the roster writes the next version.
4. `team_members` belongs to a version: `agent_id`, `role` (`coordinator`, `worker`, `reviewer`,
   `monitor`), `vertical`, `budget_limit_cents`.
5. `runs.team_version_id` is pinned at dispatch. A run never reads a later version.
6. The project brain is the team's working memory and keeps its current shape: `decisions` and
   `lessons` scoped by project, `memories` scoped by project and agent. The organization brain keeps
   policy, standards and shared context, with an optional project. No new brain tables.
7. The reviewer is a member with the `reviewer` role. `KEPLER_REVIEW_MODEL` remains the fallback for an
   agent that is not registered.
8. Only the Rust control plane dispatches. The desktop's `herdrRouter` becomes a client or is retired;
   the Express domain routes proxy to Rust or are removed.

## Consequences

- Migration `0017_create_project_teams.sql`: `project_teams`, `team_versions`, `team_members`,
  `runs.team_version_id`, and `task_attempts` (attempt, worker, lease, heartbeat). The existing
  `workflow_executions` already has attempt and idempotency for workflows; tasks get their own.
- Money in the roster is integer cents. A budget that can block a dispatch is not a float.
- `task_reviews` gains `reviewer_member_id`; the text column stays for an unregistered reviewer.
- The desktop gains `Agents` and `Teams` in the sidebar, and a project shows its team. The project
  brain panel reads the Rust API, not the local JSON.
- Tests: a project without a team is rejected; a roster change bumps the version; a run keeps its
  version after the team changes; an order with `agent_id` resolves that member; an order without it
  falls back to `runtime/model`.
- Out of scope: a team that owns several projects, the durable task queue, the policy engine, the tool
  gateway and the sandbox. They are P1 in the target document.

## Why this shape and not an organization-level team

An organization-level team that owns many projects is the Linear and Team Topologies shape, and it was
the first recommendation in `0003`. The owner's model is a team per project, and the target document
makes it explicit. The version pin resolves the cost of that choice: the roster is stable for the life
of the project, and a run is reproducible even when the roster changes. A team across projects can be
added later without changing the version mechanism, only the key on `project_teams`.
