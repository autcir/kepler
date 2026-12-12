# 0017: Animated agent faces, a thinking orb and a border beam

- **Status:** Accepted
- **Date:** 2026-12-12
- **Source:** the owner's request for the libraries.dev animations, and the Teams screen from `0016`

## Context

The owner asked for `bot-avatars` and "all these kinds of animations that put the desktop app on a
higher level". libraries.dev publishes three React pieces that fit the agent surfaces:
`bot-avatars` (a 2D canvas creature per agent, MIT, 18 shapes, idle/working/sleeping), `thinking-orbs`
(a canvas thinking indicator, MIT, nine states) and `border-beam` (an animated border, MIT, seven
patterns).

They are not copy-paste kits like affectUI: each is a drawn engine, several hundred lines of canvas
and a generated shape table, and upstream still moves. Vendoring them would mean owning an animation
runtime and refreshing it by hand. They are also not a framework: no Tailwind, no style reset, no
provider, and each draws into its own `<canvas>` or box.

## Decision

1. Add the three libraries as **runtime dependencies** in `desktop/package.json`, pinned with caret
   ranges, MIT only, no paid tier and no key.
2. `command-center/agentFace.ts` turns an agent id into a stable body type and seed (FNV-1a), and a
   status into `working` / `sleeping` / `default`. The same agent looks the same on every screen.
3. `components/AgentFace.tsx` is the one wrapper: id in, `<BotAvatar>` out. The Teams roster draws it
   at 40 px with the fabric shading, the agents table at 30 px in crisp shading and paused unless the
   agent is running, the agent detail head at 34 px.
4. A roster card whose agent is running gets a `BorderBeam` (`pulse-inner`, ocean, rounded 12) and a
   `ThinkingOrb` (`working`, 20 px) in its footer. Both follow the Command Center mode.
5. The streaming thinking card in the Orchestrator chat uses the same `ThinkingOrb` in place of the
   small spinner, since that is the place where a thinking indicator means something.
6. The Runs execution history keeps its dense row list, but each row is a grid item instead of a
   table row, so a running or awaiting run can carry a `size="md"` border beam. The header, the
   aria roles and the keyboard selection are kept; the agent column drops on narrow panels and a
   phone-sized panel stacks each row.
7. Reduced motion is not re-implemented: all three libraries read `prefers-reduced-motion` and stop
   themselves. Long tables pass `paused` so a registry of thirty agents does not animate thirty
   canvases.
8. affectUI stays vendored (`0016`). That decision's "no npm dependency" line is about affectUI, not
   about the app: this record is where those three dependencies are allowed, and only these.

## Consequences

- The desktop gains three animation engines; the command-center chunk grows from 2,406.73 kB to
  2,647.57 kB minified (gzip 696.17 → 777.08 kB). The rest of the app is untouched.
- The lockfile gains `supports-color@7.2.0` as a peer suffix on many entries; no existing version
  changes.
- The Runs history is no longer a `cc-table`: it keeps the same columns and density as a grid of
  rows, which is what lets a live row carry the beam. The old table looked the same; this one also
  answers to the keyboard.
- Notices and licences are regenerated (`bun run notices`); the three packages are listed in
  `THIRD_PARTY_NOTICES.md`.
- A new animated surface is an import and a wrapper, not a copy. Removing one is `pnpm remove`.
- Verified on 2026-12-12: `bun run typecheck`, `bun run test` (413 files, 4157 passed, 1 skipped),
  `bun run build`, and the Teams roster, agents registry and Runs history rendered in Chromium at
  1400, 1200, 1000 and 390 px, dark and light.
