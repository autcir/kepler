# Kepler UI/UX and functional engineering audit

Date: 2026-12-10
Base: `main` after `e1a6956` (the revert of the two unreviewed AI Studio pushes).
Scope: Workspace, Composer, Model Router, CLI Runtime, Settings, Runtime, Models & Keys,
Team & Governance, Appearance, Plugins/Marketplace, Command Palette, responsive layout.

This document replaces the AI Studio audit of the same date. Every claim below was checked
in the code on this commit, with the file and line that prove it. Claims from the AI Studio
document that turned out to be outdated or wrong are listed in section 12.

## 1. Method

- Read the renderer, the server routers and the shared types on this commit.
- Counted duplicated implementations and hardcoded geometry instead of trusting the screenshots.
- Ran the existing test suite to know which guarantees already exist.
- Each finding names the cause, not only the symptom, so the fix lands in the shared component.

## 2. P0 — CLI runtime and Model Router

### 2.1 What already works

The adapter table declares per-CLI models and how each CLI is told a model:
`desktop/src/server/integrations/herdr.ts:137` (`HERDR_CLI_DEFINITIONS`), with `models`,
`modelsOpen` and `modelFlag` at lines 147-322. `herdrModelArgs` builds the argv at
`herdr.ts:466-474`. The shape is carried to the renderer in
`desktop/src/shared/commandCenter.ts:1829-1846`.

The mission endpoint validates the model against the selected CLI before spawning:
`desktop/src/server/autonomous/herdrRouter.ts:834-841` resolves `requestedCliId`, loads the
profile and accepts the model only if `profile.models` lists it. The renderer does send both
values: `desktop/src/renderer/src/command-center/views/MissionControlView.tsx:1157-1159`
(`cliId: dockCliId`, `modelId: effectiveModelId`).

### 2.2 Defect 1 — the model flag comes from the wrong CLI

`herdrRouter.ts:204` builds the argv as:

```ts
cliArgs: herdrModelArgs(input.agent?.preferredCliId ?? '', input.model),
```

The id used is the **agent's preferred CLI**, not the CLI that is actually spawned
(`profile.id`, resolved from the request at `herdrRouter.ts:834-838`). Consequences:

- Agent with `preferredCliId = 'opencode'` while the composer runs Claude Code: the model is
  written with OpenCode's flag (`-m`, `herdr.ts:171-172`) instead of Claude's (`--model`,
  `herdr.ts:148`).
- No agent selected: `preferredCliId` is empty, `herdrModelArgs('')` finds no profile and
  returns `[]` (`herdr.ts:466-474`), so **the model shown in the composer is never passed** to
  the CLI.

This is the real "model bound to the CLI" bug: the request carries the right pair, the spawn
does not.

Fix: pass the resolved CLI id into the mission input and use it; add a unit test on the argv
for each CLI, and an API test that a `cliId` + `model` pair reaches the spawn input unchanged.

### 2.3 Defect 2 — the model list ignores the selected CLI

The composer model popover renders every configured route:
`AntigravityComposer.tsx:886-935` (`dynamicModels.map`), with no filter on `dockCliId`.
The CLI popover (`AntigravityComposer.tsx:1140-1175`) switches `dockCliId` but does not
reload or narrow the model list. So with Claude Code selected the user still sees Gemini and
OpenCode routes, exactly the case the brief forbids.

The data to do better already exists (`HerdrCliProfile.models`, `modelsOpen`). Fix: derive the
model list from the selected profile; for `modelsOpen` CLIs, keep the free-text/gateway list
and label it as open; for CLIs with a fixed list, show only those; hide or disable the rest
with a stated reason.

### 2.4 Defect 3 — "Ready" means "the binary exists"

`AntigravityComposer.tsx:1160-1166` prints `Ready` when `binaryInstalledLocally` is true and the
binary name otherwise. Installed is not authenticated, and the raw binary name (a local path)
leaks into the user view. There is no state for missing credentials, auth required,
unsupported, unavailable, error or reconnecting anywhere in the composer: the only state
component is `StepStateBadge` (`components/UiStates.tsx`) with
`verified | waiting | blocked | ready | danger`.

Fix: one explicit state machine per CLI and per route, rendered with its reason and a concrete
action. Authentication is probed, never assumed; when a probe cannot run, the state is
"unverified" with the reason, not "Ready".

### 2.5 Persistence

`MissionControlView.tsx:579` keeps `dockCliId` in component state only. Nothing re-reads it
when the conversation is restored (`MissionControlView.tsx:742`, `:947`, `:3955` mutate it from
other events). Fix: persist the pair (cli, model, route) per conversation and assert on reopen
that the request uses the stored pair.

## 3. P0 — Dropdowns and popovers

Seven popovers in the composer are positioned with a hardcoded horizontal offset:

| line | offset |
|---|---|
| `AntigravityComposer.tsx:661` | `left: 12` |
| `:826` | `left: 46` |
| `:886` | `left: 60` |
| `:941` | `left: 160`, `minWidth: 300` |
| `:997` | `left: 210`, `minWidth: 320` |
| `:1140` | `left: 100` |
| `:1176` | `left: 220`, `minWidth: 320` |

`.ag-popover-menu` is `position: absolute; bottom: calc(100% + 8px)`
(`commandCenter.css:3214-3226`), inside the composer; the horizontal anchor is the inline
`left`, measured by hand against the assumed toolbar layout. That is why a menu opens far from
its button as soon as the toolbar changes width. A shared helper exists but covers one menu
only: `menuAnchor.ts` and `menuAnchor.test.ts` (conversation actions).

Fix: one anchored popover primitive used by every menu, computed from the trigger element
(flip above/below, clamp to the viewport, portal out of overflow containers, one z-index
scale), with Escape, outside click, keyboard navigation and a visible selected item. Delete
the seven inline offsets.

## 4. P0 — Runtime, daemon and SSE

`SettingsHubView.tsx:192-222` renders the Runtime tab:

- `status={runtime.daemonState?.enabled ? 'verified' : 'blocked'}` with detail `Paused`: a
  disabled daemon is reported as **blocked**, which is a diagnosis, not a state. No reason is
  shown.
- `runtime.realtimeConnected ? 'Connected' : 'Reconnecting'`: "Reconnecting" is used for
  "not connected", whether the stream is starting, failed, or never opened. No phase, no last
  error.
- "LLM Gateway: 0 configured routes" is derived from the route count with no path to fix it.
- The storage panel prints absolute local paths (ones under the home directory) in the normal view.

Fix: separate state from diagnosis (enabled/disabled/paused/failed), carry the last SSE error
and the reconnect attempt, add a direct action to Models & Keys when no route is configured,
and keep absolute paths behind the advanced diagnostics.

## 5. P1 — Composer

- Icons are sized ad hoc (`size={12}`, `13`, `14` in the same popover) and wrapped in extra
  containers: `.ag-popover-item-left` around every icon, `kp-ag-cli-chip` around CLI labels
  (`AntigravityComposer.tsx:1006-1070`, `:1609`).
- Colors are duplicated inline (`style={{ color: 'var(--cc-accent)' }}`) instead of a token
  class, in several places of the same file.
- The textarea is a plain `cc-textarea` (`:1106-1112`) with no auto-size and no explicit
  focus ring token.
- The toolbar carries every selector at once, which is why the composer is tall.

Fix: one icon size scale and one button/selector primitive, one token class per semantic
color, auto-growing textarea, and secondary controls moved into the add-context menu without
losing reachability.

## 6. P1 — Design system

The tokens exist: `commandCenter.css:9-60` (`--cc-space-*`, `--cc-radius-*`, `--cc-fs-*`, 63
`--cc-*` custom properties). They are not adopted: **3065 raw `px` literals** across
`commandCenter.css` (7070 lines) and `keplerIde.css` (7887 lines), and the same class is
defined twice (`.ag-popover-menu` at `commandCenter.css:3214` and `:3235`).

Fix: complete the token set (control heights, icon sizes, elevation, focus ring, state
colors), then replace literals in the files touched by each PR, never in one blind sweep.

## 7. P1 — Responsive

44 media queries across the two stylesheets with 12 different breakpoints
(860, 819, 820, 960, 1019, 1020, 780, 767, 768, 760, 720, 600, 440, 380...). None of the
required viewports is covered by name: 1440×900, 1280×800, 1024×768, 977×1030, 768×1024,
390×844, 360×800. The layout adapts by shrinking, not by reflowing.

Fix: define a small breakpoint set, verify each required viewport in the browser, and reflow
(toolbar collapse, sidebar overlay, table to cards, dialogs full-height).

## 8. P1 — Models & Keys

`DocumentsGovernanceView.tsx:1471-1520` renders the route table: five columns
(`Route`, `Provider / Model`, `Profile`, `Status`, `Actions`) inside `kp-table-wrap` with
`.cc-table { width: 100% }` (`commandCenter.css:982-1011`). The provider/model cell is
`<td className="cc-mono">{rt.provider} / {rt.modelId}</td>` with no truncation, so long model
ids wrap and raise the row height; the Actions cell can leave the viewport on narrow screens.

Fix: explicit column sizing, ellipsis with tooltip plus copy for the model id, actions kept
visible (sticky or first), card layout below the table breakpoint.

## 9. P2 — Team & Governance

`GovernorView.tsx` (1594 lines) holds five areas with no shared card primitive; empty states
are not compact and several actions repeat the same call. Fix: one compact card/empty-state
primitive and one action per intent.

## 10. P2 — Appearance

`ThemeStudioView.tsx:86` states "All 12 themes meet WCAG 2.2 AAA body contrast". A real check
exists (`uiPrimitives.test.ts:74-120`, `contrastRatioHex` for text and text-2), so the claim is
not invented, but it covers only body and secondary text. Borders, icons, focus ring, hover,
active and disabled states are not measured anywhere, and the UI shows no measured value.

Fix: extend the test to controls and states, expose the measured ratio per theme in the UI, and
drop the claim where it is not measured.

## 11. P2 — Plugins and Marketplace

`SkillsMarketplaceView.tsx` (1556 lines) lists plugins as cards whose name is clamped to two
lines (`:892`, `-webkit-line-clamp: 2` at `commandCenter.css:2590`), and there is no detail
view: actions live inline and in per-card handlers (`:478`, `:520`). Install, configure,
permissions and diagnostics have no single place.

Fix: one detail panel per plugin (identity, category, state, permissions, actions), opened from
the card, with the catalog preserved behind it.

## 12. P2 — Command palette

`CommandPalette.tsx` mixes quick actions and views in one list with `size={15}` icons inline
(`:105-230`). The actions are distinct (`:104-188`, `run: () => onQuickAction(...)`) and the
views follow at `:194-230`, but the two sets are visually identical: nothing separates "do"
from "go", and row height follows the global, oversized scale.

Fix: two labelled groups, compact rows, full keyboard control, and the same popover surface as
the rest of the app.

## 13. Corrections to the AI Studio document

- "Dropdowns are broken" is partly true but narrower than stated: one menu is already anchored
  by `menuAnchor.ts`; the seven composer popovers are the real problem.
- "No contrast verification": false as written. `uiPrimitives.test.ts:74` computes real ratios
  for body and secondary text. The gap is borders, icons and states.
- The document also proposed server rewrites it never described; those two commits
  (`1d3b37c`, `f8ef058`) broke Web and Desktop CI and were reverted in `e1a6956`.

## 14. Order of work

Shared fixes first, then screens. Each item is a GitHub issue with its own PR and evidence.

1. `P0` Model Router ↔ CLI runtime: correct argv, filtered model list, explicit states.
2. `P0` Shared anchored popover, used by composer, sidebars, palette.
3. `P0` Runtime diagnostics: daemon state vs diagnosis, SSE phase and last error, route action.
4. `P1` Design tokens completed and adopted in touched components.
5. `P1` Composer rebuild on the token set and the new popover.
6. `P1` Responsive breakpoints and per-viewport verification.
7. `P1` Models & Keys table.
8. `P1` Plugin marketplace with detail panel.
9. `P2` Team & Governance compact cards.
10. `P2` Appearance with measured contrast.
11. `P2` Command palette grouping.

## 15. Definition of done

Every item closes only with: unit tests for the changed behaviour, the browser pass on the
required viewports, the CI green on its PR, and the evidence (test output, screenshots,
measured values) attached to the issue. No mock stands in for a missing credential or service:
the block is recorded and the state says so.
