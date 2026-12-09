# k-verticali: outcomes

This work imports what the old Kepler learned (verticals, lessons turned into automatic checks, the
release plan) into Kepler configuration and documentation. No Rust or web code was written.

## What was imported and from which source file

| Deliverable | Source file | What entered Kepler |
|---|---|---|
| `config/verticals/*.yaml` (6 files) + `config/verticals/README.md` | `~/Projects/kepler_ui_good/docs/VERTICALI-SOTA-2026-12.md` | Six specialist verticals (rust-backend, typescript-web, qa-e2e, contract-owner, security-review, docs) with engine, model family, scope globs, forbidden paths and acceptance commands |
| `config/roles/*.md` (6 files) | `~/Projects/agent-swarm-stack/config/roles/*.md` | Six engine-neutral role prompts (backend-rust, frontend-app, frontend-ui, contract-owner, qa-e2e, security-review) adapted from the agent-swarm stack |
| `config/lessons/checks.yaml` | `~/Projects/kepler_ui_good/docs/LEZIONI-IN-CONTROLLI.md` and `ERRORI-IN-CONTROLLI-2026-12-06.md` | Lessons translated into automatic checks (id, rule, check, source): C-KILL family, shared tree/index/worktree, load/disk/swap, release gate and SHA, tests per crate, wakeups and session view, search-before-asking, decisions and memory, secrets and customer data, models and subscriptions, proof/base/publish-diff, hotspot, PID handling, plus M-* checks introduced here |
| `ROADMAP.md` (updated) | `~/Projects/kepler_ui_good/docs/ROADMAP-DEFINITIVA.md` and `kepler-release-plan.md` | New milestones M8 (runner), M9 (missions), M10 (verticals), M11 (lessons as checks), M12 (old Kepler import), each with acceptance criteria; existing milestones M0-M7 keep their honest states |
| `docs/decisions/0005-engine-neutral-agents.md` | new (informed by the agent-swarm stack backlog) | Agents run engine-neutral; opencode is the default engine, other CLIs as options; vertical YAML and role files name no CLI flag, hook path or vendor option |
| `docs/decisions/0006-old-kepler-import.md` | new (traceability to the sources above) | Traceability table listing every source file, what entered Kepler and what stays out |

## Scope respected

Files touched or created, limited to the mandate perimeter:

- `config/verticals/*.yaml` and `config/verticals/README.md` (present, untouched)
- `config/roles/*.md` (present, untouched)
- `config/lessons/checks.yaml` (created)
- `ROADMAP.md` (edited: M8-M12 added)
- `docs/decisions/0005-engine-neutral-agents.md` (created)
- `docs/decisions/0006-old-kepler-import.md` (created)
- `docs/outcomes/k-verticali.md` (created)

No file outside this scope was modified. No Rust or web code was touched, per the mandate.

## What stays out

- The 24 individual skill texts, the per-vertical `verticalSkills.json`, the MCP server inventory and
  the SOTA dates from `VERTICALI-SOTA-2026-12.md` (only the six vertical YAMLs were condensed).
- The `config/claude/*.json` settings files from the agent-swarm stack.
- Lessons that only apply to the old Kepler interface or to er0s (they stay in those repos).
- er0s-side fixes (scripts, hooks, n8n, the interactive roadmap server, OIDC, 2FA, pgBackRest,
  cargo-cyclonedx) — not imported into Kepler.
- Any personal name or client datum.

## Last line of the proof

Every YAML in `config/` parses cleanly:

```
$ python3 -c "import yaml,sys,glob; [yaml.safe_load(open(f)) for f in glob.glob('config/**/*.yaml', recursive=True)]"
```

Output: all yaml ok (7 files: 6 verticals + checks.yaml).

No compile is needed; this work is configuration and documentation only.
