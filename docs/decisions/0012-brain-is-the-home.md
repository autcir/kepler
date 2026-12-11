# 0012: The Brain is the home, the Orchestrator is the only registry

- **Status:** Superseded by 0013 for the home and the navigation order
- **Date:** 2026-12-11

## Context

The desktop shell was modelled on Antigravity's conversation app: a sidebar with New Conversation,
Automations, Plugins, Projects and the conversations, and a central composer. In that shell the
product's real model was invisible.

The Brain view existed (`BrainView.tsx`, threads, plans, approvals, evidence, inspector) but nothing
imported it. `navigateTo('brain')` silently redirected to `mission_control`, and the right sidebar's
`onOpenBrain` was ignored. The button labelled Orchestrator opened the agent page, not the one
dispatcher that plans, assigns and supervises. The result was a shell with no centre: agents,
verticals, plans and memory were scattered across Plugins, Projects and Swarm.

## Decision

1. The Brain is the home and the first navigation entry. It shows the active mission, the plan the
   orchestrator is executing, the agents and verticals involved, pending approvals and the memory
   the decision used. A conversation is where work is executed, not the product's front door.
2. There is one Orchestrator entry. It opens the agent hub with the vertical catalogue first: one
   dispatcher assigns verticalized agents and supervises runs. There is no second registry, no
   parallel dispatcher page.
3. Automations and Plugins are secondary system sections, below the Brain, the Orchestrator and the
   conversations. They configure the machine; they do not represent it.
4. Plan and thread bodies render markdown. Stored turns that were escaped by the API are decoded
   before rendering, so the Brain reads as prose and not as source.
5. Nothing is declared done without the real window: rebuild, reinstall, screenshot, and read the
   screen at the size a person uses.

## Consequences

- `NavView` gains `brain` and `orchestrator`; `brain` no longer redirects to `mission_control`.
- `CustomizationsSubView` gains `orchestrator`, which renders `AgentsHubView` under that heading.
- The left sidebar has two primary rows, Brain and Orchestrator, and a System section for the rest.
- The Brain is reachable from the logo, the primary row, the collapsed rail and Ctrl+K.
- Removing the old front door means the conversation list is one click deeper. That is intended: the
  Brain is where a person decides what to run, the thread is where it runs.
