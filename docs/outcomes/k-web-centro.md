# Outcome: k-web-centro

## What was done
Resolved the merge conflicts between `kepler-v2` and `lavoro/k-web-centro`
in `web/src/App.tsx` and `web/src/router.tsx`, keeping every view and page
from both branches.

## Files changed (resolved merge conflicts)

- `web/src/router.tsx` — single Router (the only Router in the app).
  Route type now includes `projects`, `project`, `run`, `mission`
  (projectId), `brain` (projectId optional), `workflows` (runId),
  `agents` (projectId optional) and `notFound`. Hash parse handles every
  view; added `brainPath`, `workflowsPath`, `agentsPath` next to the
  existing `projectPath`, `runPath`, `missionPath`. Router renders
  `ProjectsPage`, `ProjectPage`, `RunPage`, `MissionPage`, `BrainPage`,
  `WorkflowsPage`, `AgentsPage`, `NotFoundPage`; nothing was removed.
- `web/src/App.tsx` — imports `Router` from `./router` only; the local
  duplicated `Router` and the page imports from kepler-v2 were removed.
  No duplicated Router remains.
- `web/src/pages/BrainPage.tsx` — `projectId` is now optional (`projectId?`).
  Without a project it shows the organization entries only (no project
  decision/lesson forms); with a project it behaves as before.
- `web/src/components/CommandPalette.tsx` — `PaletteView` extended with
  `workflows`, `agents`, `mission`; palette entries added for brain,
  workflows, agents and mission.
- `web/src/components/Shell.tsx` — `activeView` and `onSelectView`
  handle the new palette views; imports `brainPath` and `agentsPath`.

## What stays out of scope
No new dependencies were added. The mission page (`MissionPage`) and its
endpoints were already present in this branch; missing API endpoints for
the full mission flow are left listed rather than faked, per mandate.

## Proof
`~/.cache/kepler-sera/prova.sh /home/autcir/.cache/wt/k-web-centro web`
→ `PROVA VERDE` (typecheck + vite build green).

Commit `7542c12` on `lavoro/k-web-centro` closes the merge.
