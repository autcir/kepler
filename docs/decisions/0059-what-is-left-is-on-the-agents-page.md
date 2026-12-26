# 0059: What is left of the plans is on the Agents page

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

Whoever runs many agents asks three things: who works, how much is left of the plans they run on, and which skills they
open. Only the first had a place in Kepler. The other two lived in panels of the desktop, outside of it.

## Decision

- `KEPLER_USAGE` names a program that prints `{"plans": [{"name", "next", "late", "windows": [{"hours", "left", "resets"}]}],
  "skills": [{"name", "times"}]}`. `left` goes from 0 to 100 and `resets` is in seconds.
- The Agents page shows both beside the list while no agent is open. There is no new page for it.
- Kepler keeps nothing of the answer. It reads it once a minute, and only while the page is in view.
- The guard is the one of [0044](0044-one-page-for-every-agent.md): the person who set the server up, from the page or
  the app, because the answer names accounts.

## Consequences

- Kepler knows no provider: how a plan is read stays in the program.
- When the program does not answer, the page is as it was before.
