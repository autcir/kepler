# Outcome: k-web-lavoro

## Imported from sources
- `~/Projects/agent-swarm-stack` — work board UI pattern (columns, task cards, draggable tasks, run page board layout). Imported into `web/src/pages/RunPage.tsx` (task card onClick/keyboard opening `TaskDetailDrawer`, board columns).
- `~/Projects/kepler_ui_good` — design system tokens, `k-button`, `k-panel`, `k-field`, `k-list`, `k-tabs`, status pill variants. Imported into `web/src/styles/app.css` (new `k-drawer`, `k-evidence`, `k-pill--passed`, `k-pill--failed`, `k-brain-section`, `k-button--destructive` variants) and reused across new pages.

## What was added
- `web/src/pages/BrainPage.tsx` — project Brain page: decisions, lessons, organization entries with tabs, search, create forms (DecisionForm/LessonForm/OrgEntryForm), status transitions.
- `web/src/pages/AgentsPage.tsx` — agent registry page with create form and per-agent detail drawer.
- `web/src/pages/WorkflowsPage.tsx` — workflow executions list with action buttons per row.
- `web/src/components/work/` — `AgentRow`, `DecisionForm`, `LessonForm`, `OrgEntryForm`, `TaskDetailDrawer`, `WorkflowRow` components.
- `web/src/components/work/TaskDetailDrawer.tsx` — task detail drawer (evidence, commits, tests, codes, report, artifacts).
- `web/src/pages/RunPage.tsx` — task cards now openable (click/Enter/Space) to show `TaskDetailDrawer`.
- `web/src/styles/app.css` — new component styles (drawer, evidence, pills, brain section, destructive button).

## What stays out of scope
- No persistence backend wiring beyond existing `api/*` client functions (already present).
- No drag-and-drop reordering of board tasks (visual board only).
- No new dependencies: only existing packages in `package.json` were used.

## Last proof line
`PROVA VERDE` (typecheck + vite build green on `prova.sh ... web`).
