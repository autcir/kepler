# 0056: The owner talks to Kepler, and Kepler runs the rest

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

The owner wants one counterpart: Kepler, who opens the projects, makes the teams, follows the agents and keeps the
Brain. The program said otherwise in four places:

- The chat was told "You are the Orchestrator", while every worker was told "You are Kepler". The names were the
  wrong way round.
- The server takes a message without a project, and gives it every project and its lead. The page never sent one: it
  put the first project of the list in its place, so there was no chat over the projects.
- The same person was called Orchestrator, Main Agent, Kepler Central Brain and Lead on different pages.
- Changes made by the window (a project, a team, a card, a note) did not look at the permission level: a chat that
  only watches could still make them.

## Decision

1. **The chat is Kepler**, in its instructions and on every page. "Orchestrator" stays as the key of its row and in
   the code. Leads, workers and reviewers are its hands; the owner may open one to look, and never has to.
2. **One chat over every project** is the first line of the sidebar and where the app opens. Kepler splits the work
   there and writes to the leads. A project is never guessed: the owner chooses it, or it is all of them.
3. **The level holds for what the window does too.** Watch makes nothing, Ask waits for a click, and a level that
   is not known yet counts as Ask.
4. **What Kepler learns from is true.** A report that passes counts as a success, work that a reviewer refused does
   not, and a skill whose text changed loses the yes given to the text before.

5. **The server makes the changes** to projects, teams, notes, goals and cards, through the handlers of the buttons
   (`orchestrator/chat/changes.rs`). A request by voice, or a lead with no page open, does the same as one in the
   window. The changes of one answer are one action: where Kepler asks first, one yes covers the list. A theme, a
   page, a drawing, an install and an automation are still made by the window.

## Not done yet, in this order

1. Over every project Kepler has no tools of its own: it reads the state and writes to the leads. It needs the tools
   of Kepler there, with no folder of a project.
2. A worker of a plan has no session that can be opened. Each becomes one, under its project, with its trade and its
   screen, live and afterwards.
3. The three sources of sessions (Herdr, the terminals of Kepler, `hc`) become one list.
4. The improvement loop, by the method of [Harness²](https://github.com/google-research/harness2): change one part
   (instructions, skill, memory, script), try it and the part of today on the same orders, keep it only if it
   repairs and breaks nothing, and go back by itself when the results fall. Today Kepler has the lessons, a person's
   yes, and the choice of the model by results. It has no fixed orders to be measured on, no comparison of two
   variants, and no way back by itself.
