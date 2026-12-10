# 0008: CLI launch profiles

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

Kepler runs other people's CLIs. Two of them can reach the same model through a different endpoint, and
the difference between them is not a feature of Kepler: it is the model the session runs and the
environment it runs with. Every time that difference was encoded as a provider inside the runtime, the
runtime learned a vendor it should not know.

## Decision

1. Kepler launches a CLI from a profile: the model and the environment of the session. An endpoint that
   speaks the CLI's protocol is a profile in a configuration file, not a branch in the runtime.
2. A profile holds the *name* of a secret, never its value. The runner reads that name from its own
   environment at launch, so the key is never written to a file, never enters the database and never
   reaches a log line.
3. A profile whose secret is missing fails before the CLI starts. A CLI launched without its key fails
   later, with an error that blames the model.

## Plan

1. The model comes from the profile instead of a fixed field of the role. The adapter still owns the
   flag a CLI expects when the runtime spawns it (`crates/agent-adapters`); the profile's `model_flag`
   is used only where the runner builds the invocation itself.
2. Launch profiles in the runner, with a test on a fake CLI that prints its environment.
3. The pane that hosts the CLI is created by Herdr, and `agent.start` carries `name`, `kind`, `pane_id`
   and `args` only. Herdr's `workspace.create`, `tab.create` and `pane.split` already accept an `env`
   map, so the environment can reach a pane by creating it with the profile's variables; the runner
   creates its pane through `worktree.create`, which does not.

Step 2 is closed by `crates/runner/src/profile.rs` and its tests. Step 3 is open: the runner's start
path goes through Herdr, and inventing a field the socket does not read would be worse than the gap.

## Consequences

- `LaunchProfile` in `crates/runner/src/profile.rs`: `name`, `model`, `model_flag`, `env`.
- `env` maps a variable to an `EnvValue`, written in configuration as a plain string for a literal and
  as `secret: NAME` for a key.
- `RoleConfig.profile` is optional: a role configured before this decision keeps using its `model`.
- The runner names no vendor. A new endpoint is a configuration file.
