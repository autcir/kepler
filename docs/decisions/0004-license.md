# 0004: License

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Kepler is intended to be open source and usable by everyone. The predecessor interface already
carried Apache-2.0.

## Decision

Kepler is released under the Apache License 2.0. The full text is in `LICENSE`, and the workspace
metadata declares `license = "Apache-2.0"`.

Apache-2.0 provides an explicit patent grant, allows commercial and private use, and requires
attribution and preservation of notices. It is compatible with the Rust and JavaScript dependency
sets used here.

## Consequences

- Contributions are accepted under the same license.
- Dependencies must remain compatible with Apache-2.0; the supply chain is checked in CI.
- A different license requires a new decision that replaces this one, not an edit.
