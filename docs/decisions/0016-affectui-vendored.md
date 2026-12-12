# 0016: affectUI is vendored, not a dependency

- **Status:** Accepted
- **Date:** 2026-12-12
- **Source:** the owner's list of UI libraries and the Teams screen delivered in `#63`

## Context

The owner sent ten UI libraries as a reference: affectUI, horizonx, libraries.dev, beUI, boardui,
transitions, uiarc, kobra, evilcharts. The Teams screen is the newest surface in the desktop and the
plainest: a table, a native select, and the local skeleton and empty-state cards. The agent screens
that are still to come (approvals, traces, tool calls) are the ones these libraries are written for.

Three ways to take one:

1. a runtime dependency, installed with the package manager and upgraded by it;
2. Tailwind plus a copy-paste kit, which restyles every existing screen before it fixes one;
3. the component's own file, copied in and owned here.

affectUI publishes each item as one self-contained `.tsx`: styles injected by the component, no
Tailwind, no animation library, no other imports. That makes option 3 cheap and reversible.

## Decision

1. Vendor the seven free (MIT) affectUI items the Teams screen uses: avatar, badge, card, empty state,
   segmented control, separator, skeleton. They live in `desktop/src/renderer/src/affectui/`.
2. `desktop/scripts/vendor-affectui.mjs` fetches them from the registry and writes `MANIFEST.json`
   with the sha256 and size of each file. `--check` (and `bun run affectui:check`) fails when a file
   or the manifest drifts. An update is a diff, not a silent package bump.
3. No key, no token and no Pro item in the repository. The agent screens (Agent Inbox, Approval Card,
   Agent Tree) are Pro: the registry answers 401 without a paid account, so they stay out.
4. `theme.css` maps affectUI's `--aui-*` variables onto the Command Center's `--cc-*` tokens inside
   `.aui-scope`, and `theme.tsx` sets `data-theme` on that scope from `data-cc-mode` (the web build
   never sets it on `<html>`). A screen opts in by wrapping its content in `<AffectUiScope>`.
5. Vendored files are not edited. Kepler's styling goes in `theme.css` or the view's stylesheet.
6. No npm dependency and no Tailwind for affectUI. (The owner later approved three separate
   animation libraries as runtime dependencies; that is decision `0017`, not this one.)

## Consequences

- The Teams screen reads as one roster: an avatar, the role as a badge with its own tone, the budget
  in cents, the agent id, and a role filter whose counts come from the roster itself.
- Refreshing is one command and one reviewable diff; drifting is a failing check, not an invisible
  upgrade.
- A new component is a list edit in the vendor script plus the screen that uses it. Nothing else in
  the app changes until it opts in.
- The library's Pro screens (approvals, traces) cannot be used without a paid account. If the owner
  buys one, the key stays out of the repo and the vendor script needs a header, not a token in a file.
- Verified on 2026-12-12: `bun run typecheck`, `bun run test` (412 files, 4152 passed, 1 skipped),
  `bun run build`, five render tests on the Teams view (roster, filter, 501, 404, no projects), and
  the screen in a real browser at 1400 px, 820 px and 390 px in the dark and light themes.
