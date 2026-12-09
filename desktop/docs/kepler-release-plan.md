# Kepler release roadmap

The first stable release targets the Kepler desktop app on Arch and Omarchy. The acceptance flow starts with a real repository and ends with a reviewed diff and a verifiable GitHub delivery. Antigravity Agents informed the project, agent, editor, browser and review flow.

A vertical is an agent profile. It configures the CLI, responsibilities, repository scope, tools, acceptance criteria and escalation. Brain carries project memory and receipts across missions. Herdr runs each mission in a worktree at the recorded commit.

| ID | Priority | Status | Deliverable | Acceptance |
| --- | --- | --- | --- | --- |
| K1 | P0 | In progress | Project Spaces | Switch between two real projects with their own files, documentation, tasks, Brain and agent context |
| K2 | P0 | Done | Herdr Agent Manager | Start an isolated worktree, reconnect to the same pane, retain evidence and close the mission |
| K3 | P0 | Done | Self-hosted n8n integration | Test and publish the same inactive draft version, then run its production webhook |
| K4 | P0 | In review | Conversational workflow authoring | Generate and review a graph from a Brain brief, test it with sample input, approve the tested version |
| K5 | P1 | Done | Workflows as agent tools | Grant one execution of a published workflow and retain the output and audit receipt |
| K6 | P1 | Done | Repository intelligence | Link architecture and documentation to the indexed checkout and its commit |
| K7 | P0 | In review | Desktop review | Isolate comments between projects, preserve browser evidence, reconnect and verify rejected delivery |
| K8 | P0 | In review | Arch and Omarchy release | Build from locked dependencies, verify immutable release assets, test an upgrade and restore |
| K9 | P1 | Blocked | Team acceptance | Verify role separation, scoped credentials, audit and restore on the team's n8n instance |

Run `node scripts/kepler-roadmap.mjs` and open [the interactive roadmap](http://127.0.0.1:4179/) on the same machine. Comments, assignments and status updates are stored in `~/.local/state/kepler/roadmap.json`. Read open Codex assignments with `node scripts/kepler-roadmap.mjs --queue`.

## Recorded acceptance

- Herdr 0.9.5 reconnected to the original pane after a backend restart. Review delivery produced one receipt across retries. Codex used a one-run workflow grant with its sandbox active. Workflows kept the output and Brain kept the receipt.
- Desktop QA checked project isolation, the Brain-to-Workflows handoff, the generated n8n branch draft and review-state restoration. The interactive roadmap retained a comment and an assignment after reload.
- A disposable n8n 3.4.3 instance accepted a generated five-node draft from a controlled model response. Both branches returned the expected result after publication of the exact tested version.
- The beta 5 AppImage started from the Arch package with a clean profile. The standalone checkout installed with pnpm 11.29.0 and the frozen lockfile. Type checking passed. Vitest passed 3,427 tests across 352 files with one skipped. The AppImage and Arch package were built from that checkout.

The model supports branches, literal field assignments and pass-through nodes. Use the n8n editor for additional node types and integrations. An operator must configure the team's n8n credentials. The maintainer must publish immutable release assets before a production upgrade can be verified. A reviewer records acceptance.
