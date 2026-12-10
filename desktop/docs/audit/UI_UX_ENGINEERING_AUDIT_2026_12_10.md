# KEPLER UI/UX & FUNCTIONAL ENGINEERING AUDIT
**Date:** December 10, 2026  
**Scope:** Full Product — Workspace, Composer, Model Router, CLI Runtime, Settings, Runtime/Daemon/SSE, Models & Keys, Team & Governance, Appearance/Themes, Plugins/Customizations/Marketplace, Command Palette, Responsive & Design System  
**Status:** Baseline Inspection Complete → P0/P1/P2 Remediation Track

---

## 1. END-TO-END DATA FLOW & ROOT-CAUSE AUDIT

### A. CLI Runtime ↔ Model Router ↔ Composer Flow (P0)
- **Observed Data Path:**
  - `desktop/src/server/integrations/herdr.ts` (`HERDR_CLI_DEFINITIONS`, `herdrCliModels`, `herdrModelArgs`) explicitly declares runtime-specific model flags and capabilities:
    - `claude-code`: `models: ['sonnet', 'opus', 'haiku']`, flag `--model`
    - `codex-cli`: `models: ['gpt-5-codex', 'gpt-5', 'o3']`, flag `-m`
    - `opencode`: `models: []`, `modelsOpen: true`, flag `-m`
    - `gemini-cli`: `models: ['gemini-3-pro', 'gemini-3-flash']`, flag `-m`
    - `cursor-agent`: `models: []`, `modelsOpen: true`, flag `--model`
    - `amp`: `models: []`, `modelsOpen` undefined, flag `-m`
    - `github-copilot-cli`: `models: []`, `modelFlag` undefined
  - `desktop/src/renderer/src/command-center/views/MissionControlView.tsx` (lines 579, 740–743, 1248–1257, 2260–2268) maintains `dockCliId`, `selectedModelId`, and `selectedRouteId`, and routes to `streamBrainTurn` (Planning) or `api.spawnHerdrSession` (Fast).
  - `desktop/src/renderer/src/command-center/views/AntigravityComposer.tsx` renders the CLI/Runtime selector and Model selector (`dynamicModels`) and marks CLIs `'Ready'` solely from `cli.binaryInstalledLocally`.
  - `desktop/src/server/brain/llmStream.ts` (lines 1720, 1737–1756, 1798–2254) receives `input.cliId`, `input.modelId`, `input.routeId`.
- **Root Causes Identified:**
  1. **Disconnected Model Filtering:** `AntigravityComposer.tsx` merges `BUILTIN_DYNAMIC_MODELS`, `store.modelRoutes`, and provider models regardless of `dockCliId`. Selecting `Claude Code`, `Codex CLI`, `Amp`, or `GitHub Copilot CLI` still exposes unrelated models (including Gemini defaults) that the CLI adapter cannot run.
  2. **Silent Fallback in Planning Mode (`llmStream.ts`):** `input.cliId` is injected only as prompt text (`Target Herdr CLI Engine: ${input.cliId}` at line 1720). When `modelId` is `'auto'` or omitted, `llmStream.ts` unconditionally resolves to Gemini (`GEMINI_API_KEY` / `gemini-4-hydrogen`), ignoring the selected CLI runtime compatibility and credentials.
  3. **Dropped Model Parameter in Fast Mode (`MissionControlView.tsx` lines 1248–1257):** `api.spawnHerdrSession(...)` omits `model: selectedModelId` even though `herdrRouter.ts` (`POST /autonomous/herdr/sessions`, line 841) accepts and forwards `req.body.model` to `herdrModelArgs`.
  4. **Forced CLI Overwrite on Vertical Change (`MissionControlView.tsx` lines 740–743):** Selecting a vertical overwrites user's explicit `dockCliId` selection (`verticalCliBindings[selectedVerticalId]`) without clearing/re-validating `selectedModelId`.
  5. **Binary Truth & State Machine Absence:** Only binary install flag is checked. Missing structured adapter states (`Available`, `Loading`, `Ready`, `Missing Credentials`, `Authentication Required`, `Unsupported`, `Unavailable`, `Error`, `Reconnecting`) with explanations and direct remediation actions.
  6. **Missing Cross-Surface Persistence:** Changing CLI, provider, model, or reopening session/reloading Kepler can leave stale `selectedModelId` / `selectedRouteId` mismatched with the active runtime.

### B. Shared Dropdown & Popover Positioning System (P0)
- **Root Causes Identified:**
  - `desktop/src/renderer/src/command-center/menuAnchor.ts` only handles sidebar conversation context menus.
  - `AntigravityComposer.tsx` renders 7+ floating menus (`plus`, `mode`, `cli`, `model`, `vertical`, `agent`, `stack`, `/` slash, `@` mention) using hardcoded CSS offsets (`style={{ left: 12 }}`, `left: 46`, etc.) relative to `.ag-composer-card`, without collision detection, portal escape from clipping containers, viewport flip, search input on long model lists, or keyboard navigation / focus return.
  - `CustomizationsView.tsx` (`.kp-ag-cust-popover`), `KeplerTopBar.tsx`, and `KeplerRightSidebar.tsx` roll separate ad-hoc absolute popovers without unified z-index, Escape, or boundary calculation.

### C. Runtime, Daemon & SSE Diagnostics (P0)
- **Root Causes Identified:**
  - `desktop/src/renderer/src/command-center/apiClient.ts` (`connectRealtimeStream`, lines 1599–1643) accepts only `onEvent` and swallows connection lifecycle (`connecting`, `connected`, `reconnecting`, retry attempt count, last HTTP/SSE error) without notifying `MissionControlView` or `SettingsHubView`.
  - `desktop/src/renderer/src/command-center/views/SettingsHubView.tsx` maps paused daemon state to `blocked`, gives no transition/remediation CTA from the unconfigured `LLM Gateway` warning to `Models & Keys`, and exposes raw filesystem `dbPath` directly in primary diagnostics rather than an Advanced Diagnostics disclosure.

### D. Composer, Global Design System & Responsive Layout (P1)
- **Root Causes Identified:**
  - `keplerIde.css` & `commandCenter.css` accumulate overlapping scales (`44px` touch buttons everywhere on desktop, `border-radius: 16px/20px`, `padding: 16px 44px`, nested cards inside `.cc-panel`/`.cc-card`, heavy purple/blue outline glows).
  - Composer controls mix `.ag-plus-btn` circular buttons, `.ag-picker-btn` chips, `.ag-send-circle` round buttons, and inline icon boxes lacking unified height/stroke geometry.
  - Breakpoints lack clean layout adaptation for `1440×900`, `1280×800`, `1024×768`, `977×1030`, `768×1024`, `390×844`, and `360×800` (e.g., Settings dialog header/scroll behavior, table overflow clipping, composer bar wrapping).

### E. Models & Keys (P1)
- **Root Causes Identified:**
  - `DocumentsGovernanceView.tsx` (`renderRouter()`, lines 1468–1511) concatenates `Provider` + `Model` into one wrapping cell, lacks `Priority`, `Profile`/`Capabilities`, `Status`, `Requests` clarity, clips `Actions` on narrow desktop, lacks full-modelId tooltip/copy, and has no narrow-screen card fallback.

### F. Plugins, Customizations & Marketplace (P1)
- **Root Causes Identified:**
  - `CustomizationsView.tsx` relies on hardcoded dark hex colors (`#152538`, `#60a5fa`, etc.) in `renderBrandTile`, truncates descriptions to 1 line, buries primary controls (`Enable/Disable`, `Configure`, `Uninstall`) inside a `MoreVertical` dropdown instead of an inline primary button + rich **Plugin Detail Drawer** (permissions, auth status, diagnostics, metadata), and blurs installed vs built-in vs configurable vs marketplace items.

### G. Appearance / Themes (P1/P2)
- **Root Causes Identified:**
  - `ThemeStudioView.tsx` prints a static hardcoded claim (`"All 12 themes meet WCAG 2.2 AAA body contrast"`) instead of running real contrast computation (`contrastRatioHex`) on each theme's surface/text/secondary/border/accent tokens; `themes.ts` also diverges in a few preview swatches from `commandCenter.css`.

### H. Team & Governance + Command Palette (P2)
- **Root Causes Identified:**
  - `GovernorView.tsx` renders 5 `RESPONSIBILITIES` KPI cards (`1. COMMAND`..`5. IMPROVE`) without interactive filtering/selection, and duplicates Refresh/Propose actions when embedded alongside `DocumentsGovernanceView.tsx`. Decision cards cram `Self-Approval Blocked` metadata without clean hierarchy.
  - `CommandPalette.tsx` semantically duplicates `Quick Actions` vs `Views` navigation entries and uses oversized row spacing.

### I. Baseline Runtime Inventory Defect (Pre-Remediation Requirement)
- Workspace import capped at 999 files left 11 modules referenced by `desktop/server.ts`, `desktop/src/server/api.ts`, and `desktop/src/renderer/src/webMain.tsx` missing from disk (`src/shared/commandCenter.ts`, `src/server/store.ts`, `src/server/sqliteStore.ts`, `src/server/security.ts`, `src/server/realtimeBus.ts`, `src/server/routerHelpers.ts`, `src/server/storeCatalogRouter.ts`, `src/server/workflows/router.ts`, `src/server/intelligence/indexer.ts`, `src/server/intelligence/router.ts`, `src/server/integrations/telemetryAndAlerts.ts`) as well as uninstalled `node_modules`. These must be reconstructed cleanly matching every test and contract before P0/P1/P2 edits begin.

---

## 2. EPIC & 11 INDEPENDENT ENGINEERING ISSUES

### EPIC: `KEPLER: UI/UX AND ENGINEERING QUALITY COMPLETION`

1. **Issue 1 (P0): CLI Runtime & Model Router Integration**
   - **Problem:** CLI selector and Model Router operate independently; Planning silently routes through Gemini regardless of CLI, Fast drops `selectedModelId`, Composer lists incompatible models and fakes `Ready` from binary presence alone.
   - **Cause:** No unified adapter capability matrix (`adapterCapabilities.ts`), no readiness/credential state evaluator, `spawnHerdrSession` omits `model`, `llmStream.ts` does not validate CLI-model compatibility, and vertical switching overwrites CLI.
   - **Components:** `herdr.ts`, `llmStream.ts`, `herdrRouter.ts`, `MissionControlView.tsx`, `AntigravityComposer.tsx`, shared capability resolver.
   - **Changes:** Explicit capability matrix for all CLIs (`claude-code`, `codex-cli`, `opencode`, `gemini-cli`, `cursor-agent`, `amp`, `github-copilot-cli`, etc.); strict filtering of compatible models; 9 explicit readiness states (`Available`, `Loading`, `Ready`, `Missing Credentials`, `Authentication Required`, `Unsupported`, `Unavailable`, `Error`, `Reconnecting`) with explanations + remediation links; forward resolved CLI + model to both Fast and Planning; persist & sync config across switches and restarts.
   - **Tests:** Capability matrix & compatibility filtering unit tests, server routing & credential-state verification tests, session persistence tests.
   - **Acceptance:** Selecting any CLI immediately filters models strictly to compatible verified options, surfaces accurate credential/auth state with action link, and sends exact CLI + model in requests.

2. **Issue 2 (P0): Unified Anchored Dropdown & Popover Positioning**
   - **Problem:** Popovers in Composer and Customizations use hardcoded left offsets, detach from triggers, clip inside scrollable containers, and lack keyboard/search support.
   - **Cause:** Multiple custom inline dropdown divs instead of a shared viewport-aware anchored popover.
   - **Components:** Shared `AnchoredPopover.tsx` (+ `menuAnchor.ts`), `AntigravityComposer.tsx`, `CustomizationsView.tsx`, `KeplerTopBar.tsx`, `KeplerRightSidebar.tsx`.
   - **Changes:** Build a single portal-based `AnchoredPopover` computing trigger `DOMRect`, auto-flipping above/below, clamping to viewport, escaping `overflow`, managing z-index layers, Escape, outside click, focus return, arrow-key navigation, and searchable filtering for long lists.
   - **Tests:** Viewport collision & flip geometry tests + keyboard/Escape interaction tests.
   - **Acceptance:** Zero clipped/detached popovers across all 7 viewports; Escape & outside click always close and restore trigger focus.

3. **Issue 3 (P0): Runtime, Daemon & SSE Diagnostics Accuracy**
   - **Problem:** Realtime status only reflects a raw boolean (`Connected`/`Reconnecting`), paused daemon looks `blocked`, LLM gateway warning lacks direct setup link, raw local DB paths clutter primary cards.
   - **Cause:** `connectRealtimeStream` emits no lifecycle state events; `SettingsHubView` conflates `paused` and `blocked`.
   - **Components:** `apiClient.ts`, `MissionControlView.tsx`, `SettingsHubView.tsx`, `HerdrSetupBanner.tsx`.
   - **Changes:** Emit granular SSE state (`connecting`, `connected`, `reconnecting`, attempt count, last error/timestamp); differentiate `Running` / `Paused` / `Blocked` / `Error`; add direct "Configure Models & Keys" CTA; tuck local `dbPath` under collapsible Advanced Diagnostics.
   - **Tests:** SSE lifecycle state-transition unit test + `SettingsHubView` runtime badge rendering test.
   - **Acceptance:** Daemon, SSE, Vault, MCP Pool, and LLM Gateway reflect real live server state with direct remediation links.

4. **Issue 4 (P1): Global Design System & Token Consolidation**
   - **Problem:** Oversized spacing, padded nested cards, `16px+` rounded containers, heavy purple focus outlines, and inconsistent control heights.
   - **Cause:** Layered CSS eras in `commandCenter.css` and `keplerIde.css` without unified compact IDE scale tokens.
   - **Components:** `commandCenter.css`, `keplerIde.css`, shared UI CSS classes.
   - **Changes:** Establish compact enterprise IDE scale tokens (typography, heights `28px/32px/36px`, subtle `1px` borders, crisp `1.5px` accent focus ring, uniform icon sizes `14px/15px/16px`, flatten card-in-card nesting).
   - **Tests:** Visual inspection across dark/light themes + existing `uiPrimitives.test.ts` CSS contract checks.
   - **Acceptance:** Noticeably denser, cleaner IDE hierarchy with consistent button/input/modal geometry.

5. **Issue 5 (P1): Composer Redesign & Icon Discipline**
   - **Problem:** Irregular icon wrappers (circles/squares inside controls), awkward vertical toolbar footprint, heavy borders.
   - **Cause:** Mixed legacy `.ag-plus-btn` / `.kp-ag-composer-v2` styles and exposed secondary selectors.
   - **Components:** `AntigravityComposer.tsx`, `ActiveWorkspaceCanvas.tsx`, `keplerIde.css`.
   - **Changes:** Auto-resizing textarea, unified Lucide icon controls with clean single-layer hit targets, compact inline action bar (CLI Runtime, Model, Mode, Vertical/Agent, Attach, Send/Stop), secondary context options (`Best Practices`, `/swarm`, `/browser`) cleanly housed in anchored contextual menu.
   - **Tests:** Render + interactive state tests for modes, attachments, and runtime picker sync.
   - **Acceptance:** Clean single-surface composer that scales naturally on multiline text without redundant chrome.

6. **Issue 6 (P1): Responsive Layout & Multi-Viewport Verification**
   - **Problem:** Modals, sidebars, settings shell, tables, and composer overflow or clip at tablet/mobile widths.
   - **Cause:** Fixed widths and desktop-assumed flex rows without real structural adaptation.
   - **Components:** `commandCenter.css`, `keplerIde.css`, `SettingsDialog.tsx`, `SettingsHubView.tsx`, `DocumentsGovernanceView.tsx`.
   - **Changes:** Adapt layout cleanly across `1440×900`, `1280×800`, `1024×768`, `977×1030`, `768×1024`, `390×844`, `360×800`; Settings dialog enforces viewport margins, stable header, single primary scroll area, mobile top/drawer nav; mobile bottom/full-width sheet popovers.
   - **Tests:** Automated Playwright viewport audit across all 7 resolutions verifying `scrollWidth <= innerWidth` and visible interactive elements.
   - **Acceptance:** Zero horizontal page overflow, zero trapped scrollbars, touch-usable mobile layout.

7. **Issue 7 (P1): Models & Keys Table & Card Redesign**
   - **Problem:** Concatenated `Provider / Model` wraps into tall rows, hides `Priority`/`Profile`, and clips `Actions`.
   - **Cause:** Underspecified table layout in `DocumentsGovernanceView.tsx` (`renderRouter`).
   - **Components:** `DocumentsGovernanceView.tsx`, `commandCenter.css`.
   - **Changes:** Structured desktop table (`Route`, `Provider`, `Full Model ID` w/ tooltip + copy, `Profile`, `Priority`, `Status`, `Requests`, `Actions`) + clean responsive card layout under `< 900px`.
   - **Tests:** Embedded render test verifying columns, copy/toggle actions, and mobile cards.
   - **Acceptance:** Full model identifiers readable and copyable, Actions always reachable, zero clipping.

8. **Issue 8 (P1): Plugins & Marketplace Upgrade**
   - **Problem:** Primary plugin actions buried in `...` menus, truncated 1-line descriptions, hardcoded dark hex brand tiles, no detail view, muddled categories.
   - **Cause:** Minimal item rows in `CustomizationsView.tsx` reusing static hex maps and truncation.
   - **Components:** `CustomizationsView.tsx`, `SkillsMarketplaceView.tsx`, `keplerIde.css`.
   - **Changes:** Theme-aware SVG/Lucide icon tiles (zero hardcoded dark hexes), clear category grouping (`Installed`, `Built-in`, `Configurable`, `Marketplace`), direct Enable/Configure/Install button + full **Plugin Detail Drawer** (permissions, auth, runtime diagnostics, actions), untruncated readable descriptions.
   - **Tests:** Component test opening detail drawer, filtering categories, and verifying zero hardcoded theme hex regressions.
   - **Acceptance:** Rich, inspectable plugin cards and detail sheet consistent across all themes.

9. **Issue 9 (P2): Team & Governance Polish**
   - **Problem:** Non-interactive 5-responsibility KPI cards, duplicated Refresh/Propose controls when embedded inside Settings, cramped decision metadata.
   - **Cause:** Static summary cards in `GovernorView.tsx` and uncoordinated embedded headers with `DocumentsGovernanceView.tsx`.
   - **Components:** `GovernorView.tsx`, `DocumentsGovernanceView.tsx`, `SettingsHubView.tsx`.
   - **Changes:** Clickable responsibility cards that filter/highlight matching policies & decisions (with active clear state); remove redundant Refresh/Propose buttons; clean decision metadata grid.
   - **Tests:** Interactive filter test on responsibility cards + embedded Settings render test.
   - **Acceptance:** Every KPI card filters interactively; zero duplicate header controls.

10. **Issue 10 (P2): Appearance & Computed WCAG Contrast**
    - **Problem:** Static `"All 12 themes meet WCAG 2.2 AAA body contrast"` claim with no live verification; bulky cards.
    - **Cause:** Hardcoded string in `ThemeStudioView.tsx`; swatch divergence from CSS variables.
    - **Components:** `ThemeStudioView.tsx`, `themes.ts`, `uiPrimitives.ts`.
    - **Changes:** Compute live contrast ratios (`body`, `secondary`, `accent`, `status`) from theme tokens; display real verified WCAG AA/AAA badges per theme without false hardcoded claims; compact preview cards synced with CSS tokens.
    - **Tests:** `themes.test.ts` + contrast badge calculation unit test.
    - **Acceptance:** Contrast metrics match computed ratios accurately on every theme.

11. **Issue 11 (P2): Command Palette & Navigation Cleanup**
    - **Problem:** Quick Actions semantically duplicate Views; oversized row padding.
    - **Cause:** Redundant entries in `CommandPalette.tsx` and generous spacing.
    - **Components:** `CommandPalette.tsx`, `commandCenter.css`.
    - **Changes:** Distinct deduplicated groups (`Actions`, `Navigate Views`, `Projects`, `Recent Conversations`), compact IDE spacing, clear keyboard shortcut hints & Arrow/Enter/Escape handling.
    - **Tests:** Palette search, deduplication, and keyboard navigation unit test.
    - **Acceptance:** Zero duplicate semantic results; crisp keyboard-first workflow.
