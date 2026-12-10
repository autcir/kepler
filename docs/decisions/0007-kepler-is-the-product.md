# 0007: Kepler is the product

- **Status:** Accepted (product decision by the owner, 2026-12-10); the work plan below is Proposed
- **Date:** 2026-12-10

## Context

Kepler started as an engineering environment: a Rust control plane, a terminal engine, agent discovery,
adapters, a swarm engine, a knowledge graph, a skills registry and a research lab, with an Electron desktop
and a web client on the same `/api/v1` contract. The owner has now named the goal: Kepler is our own
agentic desktop, in the class of Antigravity, with agents verticalised per domain and a central brain.

OpenVidia (`autcir/openvidia`) is a different product: a public, independent Rust proxy that pools NVIDIA
keys, with its own repository, release cycle and users.

## Decision

1. **Kepler is the product.** One agentic desktop that runs coding CLIs and its own agents, keeps a central
   brain (decisions, lessons, knowledge graph, skills) and ships vertical agent packs.
2. **Kepler and OpenVidia stay two products.** No shared code, no shared repository, no build dependency.
   Kepler never names OpenVidia in its code.
3. **Models reach Kepler through the CLIs.** Kepler launches a CLI in a Herdr pane with a **launch profile**:
   the model flag and the environment of that session (for example `OPENAI_BASE_URL`, `ANTHROPIC_BASE_URL`,
   a secret reference). OpenVidia is one such profile, like any other OpenAI-compatible or
   Anthropic-compatible endpoint. Today the runner passes only `--model <name>` (`crates/runner/src/command.rs`)
   and relies on the CLI being configured already.
4. **Secrets stay out of storage.** A profile holds the name of a secret, never its value. The value is read
   when the session starts and lives only in that session's environment.
5. **Verticals are packs.** A vertical is a set of skills (`SKILL.md`), agent definitions, a brain namespace and
   a UI preset. Adding a vertical never changes the core crates.
6. **The squad behaviours move into Kepler's own engines** (swarm engine and runner): one provider per
   parallel round, fallback across profiles and models on capacity or rate limit, a compile-and-test gate with
   error feedback, review jobs whose citations are checked against the files, and a history that feeds the
   choice of the next model.

## What stays outside

- OpenVidia: independent repository and releases.
- er0s: the back office product. Kepler may read from it only through a documented API.

## Work plan (Proposed, in order)

| # | Step | Done when |
|---|---|---|
| 1 | Align `ARCHITECTURE.md` with the README and the real crates | One architecture, no stale component list |
| 2 | Launch profiles in the runner (flag + session environment + secret reference) | A test with a fake CLI that prints its environment shows the profile applied and no secret in storage |
| 3 | Squad behaviours in `swarm-engine` and `runner`, with a parity test against the plugin | The plugin can be retired |
| 4 | One client: the web client, packaged inside Electron | `desktop/` has no second UI and no external backend service |
| 5 | First vertical pack, end to end | A fresh install runs the pack's agents against a real repository |

## Consequences

- README, ROADMAP and ARCHITECTURE describe one product and mention OpenVidia only as an example endpoint.
- `desktop/convex` is removed or justified in writing in step 4: the product is Rust-first.
- Open questions for the owner: which verticals ship first, and whether the brain reads er0s through its API.
