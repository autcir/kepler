---
name: scuola-rust-backend
description: Load when writing, changing or reviewing Rust backend code (async services, HTTP, database access, error types, tests, lints, CI). Rules distilled from tokio, axum, hyper, sqlx, tracing, ripgrep, rust-analyzer, cargo, uv and qdrant, with counts out of 10.
---

# Rust backend school

Source of the rules and the code examples: `docs/scuola/rust-backend.md`. Each rule below says how many of the 10 reference repos follow it. Never paste code from those repos; follow the idea.

## Rules to follow

1. Lints live in the workspace, not in each crate (9/10). Add `[workspace.lints]` once and `[lints] workspace = true` in every crate.
2. Every lint exception carries a reason (7/10). Write `#[expect(lint, reason = "...")]`, not `#[allow]` (uv, qdrant, rust-analyzer, cargo: 4/10). A project rule that clippy cannot see goes in `clippy.toml` as `disallowed-methods` or `disallowed-types` with `reason` and `replacement` (6/10).
3. Keep the public surface small (10/10). Modules are private, `pub use` only the types callers need, internal items are `pub(crate)`. Turn on `unreachable_pub` (6/10). Seal traits nobody else may implement (7/10).
4. Public errors are opaque (6/10): `pub struct Error` with a private `kind`, plus methods such as `is_timeout()`. Internal enums are fine for a service whose callers are all in the workspace.
5. Every boundary has a named error type (10/10), with `#[source]` for the cause and the object in the message (`failed to read `path``). Use `anyhow` with `.context()` only at the edge: `main`, commands, tests (6/10). Never use `Result<_, String>`.
6. File errors carry the path (cargo `paths`, qdrant and uv `fs_err`).
7. No `unwrap`, `expect`, `panic!`, `todo!` in production code. No reference repo enforces this with a lint (0/10); two write the rule down (uv, rust-analyzer: 2/10), and production code keeps it rare (0.1 to 6.7 `unwrap` per 1000 lines). We enforce it with clippy. A poisoned lock or a proven invariant gets `expect("<the invariant>")`, never `expect("x")`.
8. Functions are short and exit early (10/10): median 5 to 8 lines, `let ... else` and `return` first, happy path last and unindented. Three parameters or fewer in 89 to 98% of functions. From four parameters on, pass a config struct (rust-analyzer style guide). Push `if` to the caller.
9. Every wait has a limit (8/10): timeout on network and pool acquire, bounded queues whose size is configuration. State the default and why, in a comment on the value.
10. Long tasks take a `CancellationToken` or shut down gracefully (4/10); cancel safety is documented on async functions that matter (5/10). Blocking work goes to `spawn_blocking`. Never hold a lock across `.await`.
11. Optional parts sit behind features (7/10). Keep `default` small or empty and add a `full` feature if users need everything.
12. Every `unsafe` has a `// SAFETY:` comment stating the invariant (8/10). Use `unsafe_code = "forbid"` when you need none (axum, sqlx crates).
13. Unit tests live in `#[cfg(test)] mod tests` in the same file, integration tests in `tests/` (10/10). Name tests after the behaviour (`escapes_double_quotes`). Keep a test under 80 lines. Output of commands and parsers is compared with a snapshot (3/10), data invariants with proptest (5/10), expected compile errors with trybuild (4/10).
14. Public items have `///` (axum 92%, tokio 96%, ripgrep 100%). Add `# Panics`, `# Errors`, `# Safety` where they apply (8/10). Turn on `missing_docs` (7/10). Every file starts with a `//!` line saying what it is for. All comments in English, full sentences, ending with a period.
15. Comments say why: an invariant, a constraint, a reason for a value. Never narrate steps, never restate the code, never mention the conversation or what the code used to do (uv, nextest `AGENTS.md`).
16. Match on our own enums without a `_` arm so a new variant forces a decision (uv).

## Before you hand in

- [ ] `cargo fmt --all -- --check`
- [ ] `cargo clippy -p <crate> --all-targets -- -D warnings` (narrowest crate first, then the workspace)
- [ ] `cargo nextest run -p <crate>` (one crate, not `--workspace`)
- [ ] No new `unwrap`, `expect`, `panic!`, `Result<_, String>`, `#[allow]` without `reason`, `unsafe` without `// SAFETY:` in the diff.
- [ ] No function in the diff above 60 lines and no test above 80 lines without a reason in a comment.
- [ ] Every new `pub` item is needed outside the crate and has `///`.
- [ ] Every network call and pool acquire has a timeout.
- [ ] No lock guard lives across an `.await`.
- [ ] Heavy commands run through the repo's wrapper (`scripts/pesante.sh` in er0s), never `--release` or `--all-features` without a reason.

## Checks that measure our code against the school

Codes RB-01 to RB-15 in section 5 of `docs/scuola/rust-backend.md`. Cheap ones to run by hand:

```sh
rg -n --glob '!**/tests/**' 'Result<[^>]*, String>' crates          # RB-05
rg -n --glob '!**/tests/**' '\.expect\(' crates                      # RB-03
rg -n '#\[allow\(' crates | rg -v 'reason'                           # RB-06
rg -n '\bunsafe\b' crates | rg -v 'SAFETY'                           # RB-07 (read the line above too)
python3 -I scripts/scuola/verifica-esempi.py docs/scuola/rust-backend.md   # RB-14
```

## When the school and the repo disagree

The repo rule wins (`AGENTS.md`, `docs/REGOLE-FARE-NON-FARE.md`). The school is stricter than the references on `unwrap`, and looser on function length: in the references most functions are short but giants exist. Do not add new giants.
