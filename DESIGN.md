---
name: kepler-design-system
version: 2.0.0
benchmark: Chat Workspace (AntigravityThreadView + AntigravityComposer + ActiveWorkspaceCanvas)
methodology: https://getdesign.md/claude/design-md
accessibility: WCAG 2.2 AAA (body text >= 7:1) / AA (secondary, accents, interactive controls >= 4.5:1)
fonts:
  sans: "'Plus Jakarta Sans', 'SF Pro Text', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
tokens:
  spacing:
    base_unit_px: 4
    scale:
      space-1: 4px
      space-2: 8px
      space-3: 12px
      space-4: 16px
      space-5: 20px
      space-6: 24px
      space-8: 32px
      space-10: 40px
      space-12: 48px
  radii:
    radius-xs: 4px
    radius-sm: 6px
    radius-md: 10px
    radius-lg: 14px
    radius-xl: 18px
    radius-pill: 999px
  typography:
    fs-xs: 12px
    fs-sm: 13px
    fs-md: 14px
    fs-base: 15px
    fs-lg: 18px
    fs-xl: 24px
    lh-tight: 1.25
    lh-base: 1.5
    lh-relaxed: 1.65
    numeric_variant: tabular-nums
  motion:
    instant: 0ms
    fast: 120ms
    normal: 180ms
    slow: 260ms
    easing: cubic-bezier(0.2, 0, 0, 1)
    reduced_motion: all durations collapse to 0ms under prefers-reduced-motion
  layout:
    touch_min: 44px
    dense_row_min: 28px
    thread_max_width: 740px
    stage_max_width: 820px
    page_max_width: 1240px
    sidebar_width: 240px
    sidebar_rail: 56px
    topbar_height: 48px
    right_panel_min: 320px
  themes:
    default: vdo-studio
    families:
      Kepler: [vdo-studio]
      Antigravity: [antigravity-dark, antigravity-light]
      Design.md: [claude-parchment]
      Omarchy: [catppuccin-mocha, catppuccin-latte, tokyo-night, nord, gruvbox-dark, rose-pine, dracula-pro, one-dark-pro]
---

# Kepler Command Center — Design System (`DESIGN.md`)

> **Benchmark Standard**: The **Chat** workspace (`agent_thread`: `ActiveWorkspaceCanvas`, `AntigravityThreadView`, and `AntigravityComposer`) is Kepler's qualitative North Star. Every operational view, hub, modal, drawer, and settings panel across the product must match its calm density, crisp hairline hierarchy, theme-agnostic token discipline, keyboard ergonomics, and WCAG 2.2 AAA legibility.

---

## 1. Visual Theme & Atmosphere

Kepler is a precision engineering cockpit for autonomous coding agents, orchestrated workflows, and repository intelligence. Its atmosphere is **calm, tactile, and unhurried** — never neon cyberpunk noise, never cramped telemetry dashboards, and never generic marketing gradients.

- **Surface-driven depth**: Depth is communicated through stepped tonal surfaces (`--cc-bg` → `--cc-surface` → `--cc-surface-2` → `--cc-surface-hover`) separated by subtle `1px solid var(--cc-border)` hairlines rather than heavy drop shadows.
- **Breathing room & focal hierarchy**: Inspired by the Chat stage (`.kp-ag-stage`), primary content sits inside centered, readable column bounds (`740px–820px` for prose/threads, `1240px` max for multi-column management views) with `24px–32px` outer padding on desktop and graceful compression on mobile.
- **Theme parity across 12 palettes**: Users can switch seamlessly between **9 dark themes** (`Kepler`, `Antigravity Carbon`, `Catppuccin Mocha`, `Tokyo Night`, `Nord Arctic`, `Gruvbox Dark`, `Rosé Pine`, `Dracula Pro`, `One Dark Pro`) and **3 light themes** (`Antigravity Studio`, `Claude Editorial`, `Catppuccin Latte`). **No component CSS may hardcode dark hex values or fixed gold RGB channels.**

---

## 2. Color System & Contrast Contracts

All colors flow exclusively through CSS custom properties defined in `src/renderer/src/command-center/commandCenter.css` and mirrored in `src/renderer/src/command-center/themes.ts`.

### Semantic Role Tokens

| Token | Role | Contrast Requirement |
| :--- | :--- | :--- |
| `--cc-bg` | Primary application canvas behind center views | Base canvas |
| `--cc-surface` | Sidebars, elevated cards, panels, modals, sheets | Distinct step from `--cc-bg` |
| `--cc-surface-2` | Secondary inset regions, inactive tabs, inputs, KPI wells | Distinct interactive well |
| `--cc-surface-hover` | Hover wash on interactive rows, menu items, and buttons | Subtle perceptual feedback |
| `--cc-border` | Structural hairline dividers (`1px solid`) | Subtle boundary |
| `--cc-border-strong` | Focused containers, prominent cards, table rules, active pills | Crisp boundary |
| `--cc-text` | Primary headings, labels, body copy, values | **>= 7:1** vs `--cc-bg` and `--cc-surface` (WCAG AAA) |
| `--cc-text-2` | Subtitles, metadata descriptions, secondary labels | **>= 4.5:1** vs `--cc-bg` and `--cc-surface` (WCAG AA+) |
| `--cc-text-3` | Placeholders, timestamps, keyboard hints, tertiary metadata | **>= 4.5:1** where readable metadata |
| `--cc-accent` | Active links, icons, selection rings, current nav highlights | Theme focal accent |
| `--cc-accent-solid` | Primary CTA button fill (`--cc-primary-fg` foreground) | **>= 4.5:1** with `--cc-primary-fg` |
| `--cc-accent-subtle` | Active chip/tab/row tint (`color-mix` or translucent accent) | Tinted indicator wash |
| `--cc-ok` / `--cc-ok-subtle` | Passed checks, healthy daemons, verified commits, active streams | Semantic success |
| `--cc-warn` / `--cc-warn-subtle` | Pending approvals, stale indexes, elevated risk warnings | Semantic warning |
| `--cc-danger` / `--cc-danger-subtle` | Failed runs, critical incidents, destructive actions | Semantic error/danger |
| `--cc-term-*` | Isolated dark terminal surface tokens (`--cc-term-bg`, `-bar`, `-surface`, `-text`, `-muted`) | Preserved high-contrast terminal even in light themes |

### Accent Mixing Rule
When creating tinted borders, glows, or hover highlights in CSS, **always** derive from `var(--cc-accent)` using `color-mix(in srgb, var(--cc-accent) <pct>%, transparent)` or `var(--cc-accent-subtle)`. Never hardcode `rgba(240, 184, 90, ...)` or `#0b1220`.

---

## 3. Typography & Hierarchy

- **Primary Sans**: `'Plus Jakarta Sans'`, falling back to `'SF Pro Text'`, system UI sans-serif. Loaded cleanly in `index.html`.
- **Technical Monospace**: `'JetBrains Mono'`, monospace. Used strictly for branch names, commit SHAs, file paths, terminal logs, CLI IDs, JSON/YAML snippets, and keyboard shortcuts.
- **Tabular Numerals (`.cc-num`)**: Every counter, badge count, KPI metric, latency, dollar spend, and table numeric column **must** apply `font-variant-numeric: tabular-nums` so numbers align vertically and never jitter when live-updating.

### Type Scale & Standard View Header

| Level | Class / Variable | Size / Weight | Line Height / Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Hero / Stage** | `.kp-ag-headline` | `27px` / `700` | `1.2` / `-0.015em` | Chat blank-state welcome headline |
| **View Title** | `.kp-view-title` | `24px` (`--cc-fs-xl`) / `700` | `1.25` / `-0.02em` | Standard page `<h1>` across all hubs & settings |
| **Section Title** | `.cc-panel-title` / `<h2>` | `15px–18px` / `600` | `1.3` / `-0.01em` | Card titles, drawer titles, sub-section headers |
| **Body Copy** | default | `14px–15px` / `400–500` | `1.5–1.65` | Descriptions, thread markdown, policy copy |
| **Control / Meta** | `.cc-row-meta`, `.kp-view-subtitle` | `12px–13px` / `400–500` | `1.45` | Subtitles, secondary card info, status notes |
| **Micro / Caps** | `.kp-settings-group-title` | `11px` / `600` | `0.06em` uppercase | Section group labels in sidebars & lists |

---

## 4. Layout, Navigation Architecture & Responsive Grid

### Essential Sidebar Principle
**Every sidebar navigation item maps to a single, distinct product capability.** Duplicate paths, unorganized inline link drawers, and overlapping dashboards are prohibited.

| Navigation Slot | Capability | Contents & Consolidated Tabs |
| :--- | :--- | :--- |
| **Chat** (`Start conversation`) | Interactive agent execution & thread history | Chat Hero (`ActiveWorkspaceCanvas`), Streaming Thread (`AntigravityThreadView`), Composer (`AntigravityComposer`), plus collapsible `Workspaces` conversation tree & `Specialists` quick-launch |
| **Inbox** | Human-in-the-loop decisions & signals | **Action Queue** (awaiting policy gate workflows + pending EROS approvals + repository signals), **Alerts** (team notifications), **Incidents** |
| **Overview** | Executive system health & readiness | Autonomy readiness gate, org KPIs, portfolio signals, quick actions |
| **Brain** | Cognitive orchestration & planning | 12-step DAG Planner, Isolated Workspaces & Diffs, Automated Reviews (links to Knowledge for long-term memory) |
| **Projects** | Engineering delivery & codebase tracking | **Projects**, **Repositories** (AST Project Intelligence map & codebase setup), **Tasks** (task board & assignment) |
| **Workflows** | Visual automation & n8n relay | DAG visual node editor, execution history, live test runs, n8n draft synthesis |
| **Knowledge** | Repository understanding & engineering memory | **Codebase Study**, **Documents** (ADRs & Runbooks), **Brain Memory** (unified 10-type memory CRUD) |
| **Agents** | Multi-agent fleet & execution fabric | **Agents** (CRUD + launch), **Verticals** (specialist domains), **Runs** (history/logs), **Herdr CLIs** (13-CLI router), **Parallel Grid** (multi-pane wall + broadcast) |
| **Settings** *(Footer)* | Centralized configuration & governance | **Appearance & Updates**, **Models & Bench** (Model Router + Candidates + Bench), **Integrations & Store** (Vault, Skills, MCP, Plugins, GitHub & Docker, OpenVSX), **Governance & Audit** (Governor, Policies, Audit Log), **Team & Access** (RBAC & Members), **Runtime & Daemon** (Continuity Daemon, Crash Recovery, Storage, Vault Key Mode, MCP Stdio Pool) |

- **Contextual Chrome**: The **Workspace Code Editor** (`Code2` in TopBar / `Cmd+K`), **Runtime Diagnostics** (`Server` in TopBar), **Agent Terminal** (`Cmd+J`), **Browser Preview**, and **Right Artifact Inspector** (`Cmd+.`) remain persistent workspace tools accessible from `KeplerTopBar` and `CommandPalette` without cluttering primary sidebar navigation.

### Responsive Breakpoints
- `>= 1200px`: Docked Left Sidebar (`228px–380px` resizable or `56px` rail) + Center Workspace + Docked Right Inspector (`300px–560px`).
- `1020px – 1199px`: Right Inspector shifts to a slide-over backdrop sheet (`min(92vw, 440px)`).
- `<= 819px`: Left Sidebar shifts to an overlay drawer (`min(86vw, 280px)`), rail hidden, touch-friendly `16px` input text to prevent mobile zoom, horizontal scroll guards (`.kp-table-wrap`) on all data tables.
- `<= 767px`: Right Inspector & SideSheet expand to `100vw`.

---

## 5. Component Principles & Interactive States

All views compose from shared primitives in `src/renderer/src/command-center/components/UiStates.tsx` and CSS classes in `commandCenter.css` / `keplerIde.css`.

1. **Page Shell (`.kp-view-page` + `.kp-view-header` + `.kp-view-toolbar`)**:
   - Every center view uses `.kp-view-page` (`max-width: 1240px`, `padding: 24px 32px 48px`, flex-column gap `20px`).
   - Header aligns `.kp-view-title` + `.kp-view-subtitle` on the left with primary `.kp-view-actions` on the right.
2. **Tabs (`.kp-hub-tabs` / `.kp-hub-tab` & `.cc-tabs` / `.cc-tab`)**:
   - Sub-views within a consolidated hub render a clean horizontal segmented tab bar (`role="tablist"`, `aria-selected`) with `min-height: 36px` (or `44px` touch target on compact controls), crisp bottom/surface active indicator, and `.cc-num` tabular `.kp-hub-tab-count` badges.
3. **Buttons (`.cc-btn`, `.cc-btn-primary`, `.cc-btn-danger`, `.cc-btn-ghost`, `.cc-btn-sm`)**:
   - **Minimum hit target**: `min-height: 44px` via `.kp-touch-btn` for primary/touch controls; compact toolbars use `32px–36px` with generous horizontal padding.
   - **5 Explicit Interactive States**:
     - `default`: `--cc-surface-2` background, `1px solid var(--cc-border)` (or `--cc-accent-solid` for `.cc-btn-primary`).
     - `hover`: `--cc-surface-hover` + `--cc-border-strong` (or `--cc-accent-hover`).
     - `focus-visible`: Crisp `2px solid var(--cc-accent)` outline with `2px` offset — **never suppress focus outlines**.
     - `active / pressed`: Subtle `scale(0.985)` tactile micro-response (`120ms`).
     - `disabled`: `opacity: 0.48`, `cursor: not-allowed`, hover suppressed.
4. **Filter Chips (`FilterChipBar`)**:
   - Pill-free or disciplined subtle-radius filter chips (`.kp-filter-chip`, `border-radius: var(--cc-radius-sm)` / `8px`) showing label + `.cc-num` tabular count, `aria-pressed` state, and `--cc-accent-subtle` active fill.
5. **Async & Feedback States**:
   - **Loading**: Always render `<ViewSkeleton shape="overview" | "cards" | "list" | "thread" />` rather than blank screens or spinners alone.
   - **Empty**: Always render `<EmptyStateCard icon title description actionLabel onAction />`.
   - **Error**: Always render `<ErrorStateCard message onRetry />` with `role="alert"`.
   - **Destructive / High-Risk Confirmation**: **Never** call browser `window.confirm()`, `window.alert()`, or `window.open()`. Always render the accessible in-app `<ConfirmDialog />` modal with Escape/backdrop dismissal, explicit confirm verb, and focus return.
6. **Drawers & Modals (`SideSheet`, `ConfirmDialog`, `CommandPalette`)**:
   - Keyboard Escape handling, `role="dialog"` + `aria-modal="true"`, backdrop click dismissal, focus autofocus & restoration on close.

---

## 6. Motion & Micro-interactions

- Transitions remain short and purposeful: `--cc-dur-fast` (`120ms`) for hover/focus/border highlights, `--cc-dur-normal` (`180ms`) for tabs/accordions/panel opens, `--cc-dur-slow` (`260ms`) for side sheets.
- Curve: `cubic-bezier(0.2, 0, 0, 1)` (fast deceleration, zero overshoot).
- **Accessibility**: `@media (prefers-reduced-motion: reduce)` collapses transition and animation durations to `0ms`.

---

## 7. Do's & Don'ts

### Do
- Use `.kp-view-page`, `.kp-view-header`, `.cc-tabs`, `.cc-panel`, `EmptyStateCard`, `ErrorStateCard`, `ViewSkeleton`, `SideSheet`, and `ConfirmDialog` consistently in every non-chat hub.
- Keep `lucide-react` icons uniform (`14px–16px` inline, `aria-hidden="true"` when accompanied by visible text, explicit `aria-label` on icon-only buttons).
- Respect RBAC permissions (`canManage`, `canGovern`, `canApprove`) by explaining disabled states cleanly or hiding privileged actions consistently.
- Test any `--cc-*` color change against `uiPrimitives.test.ts` WCAG contrast checks (`>= 7:1` body, `>= 4.5:1` secondary/status).

### Don't
- **Don't** add top-level sidebar items for views that belong as tabs inside an existing capability hub (`Projects`, `Knowledge`, `Agents`, `Inbox`, `Settings`).
- **Don't** hardcode theme-specific hex colors (`#0b1220`, `#f0b85a`, `rgba(17, 26, 44, ...)`) inside layout or component CSS rules—always use `--cc-*` tokens or `color-mix()`.
- **Don't** call `window.confirm`, `window.alert`, or `window.open`.
- **Don't** mix languages in UI copy (all visible product strings must be consistent, clear English).
- **Don't** leave orphaned or raw `<h2>`/`<ul>` unstyled blocks inside cards—wrap lists and forms in `.cc-panel` / `.cc-row` / `.kp-overview-card` primitives.

---

## 8. Agent & Engineer Implementation Checklist

Before shipping any new UI module or modifying an existing Command Center view:
1. **Capability Check**: Does this belong as a tab inside an existing consolidated view (`Inbox`, `Projects`, `Knowledge`, `Agents`, `Settings`) rather than a new sidebar item?
2. **Token Check**: Zero hardcoded colors outside theme selector definitions in `commandCenter.css` and `themes.ts`.
3. **Light/Dark Parity**: Verify visually or via tokens under `vdo-studio` (dark), `antigravity-light` (light), and `claude-parchment` (warm editorial light).
4. **State Coverage**: Handles `loading` (`ViewSkeleton`), `empty` (`EmptyStateCard`), `error` (`ErrorStateCard`), `focus-visible`, and in-app `ConfirmDialog` for destructive operations.
5. **Responsive & Tests**: Tables wrapped in `.kp-table-wrap`, zero horizontal overflow down to `390px`, and `npx vitest run src/renderer/src/command-center` + `npm run typecheck` pass.
