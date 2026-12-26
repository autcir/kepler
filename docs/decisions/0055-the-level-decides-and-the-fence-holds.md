# 0055: The level decides, and the fence holds

- **Status:** Proposed, until its tests and the page are seen working
- **Date:** 2026-12-26

## Context

A conversation worked on a project with the CLI of its owner: their files, their keys, their network. What it must
not do was written in its instructions. A model that misreads a page, or a page that gives it orders, is not held by
instructions. The page had a switch, "Review" or "Turbo", that lived in the browser and covered only the orders.

## Decision

- Each conversation has one of four levels, kept by the server: it watches, asks, works alone, or has no brakes. No
  brakes is for the owner, after a confirmation, for eight hours by the clock of the server. What starts by itself
  never has it. An agent never changes a level.
- A lower level holds from the next step, a higher one from the next message. A level that cannot be read is "asks".
- A conversation that works alone runs its CLI in a fence: its copy of the project, the installed tools, and nothing
  else of the disk. It gets the login of the CLI without the part that makes new ones, and its commands do not see it.
- The fence has no network. Every connection goes through Kepler, which opens the internet and closes this machine
  and its private networks. Kepler itself opens only to the key of an agent.
- The key of an agent opens a list of calls: reading the work, and writing notes, cards, goals and proofs. The list
  is in the server, so it holds for any program that has the key.
- Kepler pushes, not the conversation: after the answer, after its scan for secrets, only to the working branch.
- What is written to a CLI in a terminal waits for a person at every level. That CLI is not in a fence and asks in its
  terminal, and what is written there can be the yes.
- Where the fence cannot be made, the highest level is "asks". Whoever runs the server can turn the fence off with
  `KEPLER_WORKER_FENCE=off`, and then the limits on files and keys are only words again.

## Consequences

- The fence is made with bubblewrap, so on a Mac and on Windows a conversation asks. That is less than before.
- The internet is open. A conversation can send out what is in its copy of the project, and a service without a login
  can be used. It has no key to spend with, unless one is written in the project.
- The login of the CLI is inside. A program that the CLI itself starts can read it until it ends, within hours.
- Private registries, SSH, containers and submodules do not work from inside. A project that needs them asks its owner.
- A conversation begun before this starts again from its copy and its history, not from its old worktree.
