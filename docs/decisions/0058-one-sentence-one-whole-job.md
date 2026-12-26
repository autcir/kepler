# 0058: One sentence is one whole job

- **Status:** Accepted
- **Date:** 2026-12-26
- **Builds on:** [0030](0030-many-projects-at-once.md), [0056](0056-the-owner-talks-to-kepler.md)

## Context

The owner talks to Kepler and nobody else, but a job asked in one sentence stopped halfway. A folder with only `main`
sent them to Settings. Orders with steps ran together or in one long order. When the agents ended, the conversation
that had asked still said that they were at work. A chat over every project knew only a summary.

## Decision

- **Opening and starting are one request.** Kepler creates the project and writes to its lead in the same answer. Where
  it asks first, one yes covers both.
- **A folder that lives only on this computer gets its `dev` branch** when the owner opens it as a project, and Kepler
  says so. `main` stays as it is. On a remote Kepler still makes no branch.
- **Orders wait for each other** with `after: N`. The later one starts from the work of the earlier one, and does not start
  when that one failed. An order waits only for the ones written before it.
- **The outcome comes back** as one message in the conversation that asked, when nobody sends the work back any more.
  The server writes it from the database, not a model: what passed, what did not and why.
- **A chat over every project reads with Kepler's own tools**, in a tool server that has only the ones that read.
- **An agent that starts as Claude Code has only the tool servers it was given**, never the mail, calendar or other
  connections of the owner's account.

## Considered

Asking the model to tell the outcome in its own words. It costs a turn for each job, and it can say more than what
happened.

## Consequences

- Text from workers and reviewers reaches the owner's conversation only as the reason of a refused order, cut to one line
  and without actions.
- Work saved in a folder without a remote is still shown as being only on this machine.
