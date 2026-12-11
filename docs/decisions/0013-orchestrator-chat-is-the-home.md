# 0013: The Orchestrator chat is the home; the Brain is its memory

- **Status:** Accepted
- **Date:** 2026-12-11
- **Supersedes:** 0012 for the home and the navigation order

## Context

Decision 0012 gave the product a centre. It made the Brain the first screen and kept one Orchestrator
entry, which fixed a shell where plans, agents and memory were scattered. It also made the front door
a read-only mission view. The owner's model is different: the owner speaks by default with the
Orchestrator, can choose an agent and talk to it directly, and the agents are real CLIs. In
Antigravity the first screen is a conversation: a greeting, one composer and one model selector.

The Brain is not wrong. Plans, approvals, evidence and memory are what the Orchestrator needs to
work. It is the Orchestrator's memory, not a second front door. Keeping both as parallel homes hides
the conversation where the work is actually ordered.

## Decision

1. The home is a conversation with the Orchestrator. A greeting, one composer and the context chips
   on a single line. The first message is the first action: no cards, no counters, no extra step.
2. The Orchestrator chat absorbs the D7 console: order composer, validation, dispatch, worker cards,
   reviews, evidence and cost, in the same thread. `#/runs/:id/orchestrator` stays as a deep link
   until the chat reaches parity, then it redirects.
3. The Brain becomes the Orchestrator's memory. It is opened from the chat and remains reachable
   from the sidebar and Ctrl+K. It no longer owns the first screen.
4. The composer's agent control is "Main Agent": the Orchestrator is the default, the twelve
   verticals are selectable agents. Choosing one talks to that agent directly; the Orchestrator
   remains the dispatcher for delegated work.
5. There is one dispatcher: the Rust control plane. The desktop `herdrRouter` path stays only as a
   fallback until the chat uses the Rust dispatch, then it is removed, as the design document already
   states.
6. Visual parity with Antigravity is part of the requirement: one model selector, one mode control,
   a "+" menu for skills, MCP servers and plugins, collapsible sidebar sections and pinned projects.

## Consequences

- Decision 0012's point 1 (the Brain is the home) is replaced. Its point 2 (one Orchestrator
  registry) and point 4 (markdown rendering) stand.
- `NavView` keeps `brain` as a secondary view; the home route renders the Orchestrator chat.
- The home and Composer rows of ablation 0002 are unblocked.
- The migration keeps the existing console working while the chat is built; no data moves.
- Acceptance for E9: opening the app and sending the first order takes one action, and the order is
  validated, dispatched and reported in the same thread.
- Removing the Brain from the first screen must not remove its view: plans, approvals and evidence
  stay reachable in one click.
