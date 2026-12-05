---
name: scuola-cli-strumenti
description: Load when writing or reviewing a command-line tool or developer tool (Rust or TypeScript): argument parsing, exit codes, stdout and stderr, colors, config files, CLI tests, contributor docs. Rules distilled from ripgrep, fd, bat, clap, uv, jj, cargo, just, nextest and oclif/core.
---

# CLI and developer tools school

Source of the rules and the examples with file and line: `docs/scuola/cli-strumenti.md`. "N/10" is how many of the 10 studied repos do it.

## Rules

1. Exit codes are a contract (8/10). Define them once as an enum or constants with a doc comment per value. Functions return a typed error with `?`. Only `main` maps the error to a number and a message. Never call `process::exit` or `process.exit` elsewhere.
2. Document the codes next to the command help. Unknown failures are 1, usage errors are 2, a signal death keeps the signal code (SIGINT is 130; 6/10 handle it explicitly).
3. A closed pipe is not an error (8/10). `tool | head -n 0` exits quietly, with no stderr output and no panic. Handle `BrokenPipe` in `main` and in the print helper.
4. All output goes through one object or macro (5/10). Data on stdout, messages and errors on stderr. Raw `println!` and `console.log` are forbidden outside that module. Keep `--quiet` and `--verbose` levels in the same place.
5. Declare arguments with derive and doc comments (5/10). The field comment is the `--help` text. Every flag has a help line. Every error says what failed, on which input, and what to do (`hint:`).
6. Colors only when stdout is a terminal and `NO_COLOR` is unset. Offer `--color=auto|always|never`.
7. Config lives in the platform folder (XDG, Windows known folders) and can be forced with an environment variable (6/10). Read environment variables in one function only.
8. Tests live in `tests/`, run the real program, and compare the whole output: stdout, stderr and exit status (9/9 have a `tests/` folder, 5/9 snapshot). A regression test says in its comment which bug it prevents and links the issue.
9. Comments explain why and link the issue or pull request (8/10). No step narration, no mention of the conversation or of earlier versions of the code.
10. Lints carry a reason (5/10). Put dangerous calls in `disallowed-methods` with `reason` and `replacement`. Allow print, dbg and unwrap only in tests (`allow-*-in-tests`).
11. Keep `CONTRIBUTING.md`, `CHANGELOG.md` and an `AGENTS.md` with the exact test commands in the repo (AGENTS or an AI policy: 5/10).

## Before you hand in

- [ ] `rg -n 'process::exit|process\.exit|println!|console\.log'` finds nothing outside the output and entry modules.
- [ ] Every exit code appears in the enum and in the docs.
- [ ] A test pipes the command into a closed reader and checks exit 0 and empty stderr.
- [ ] A test runs with `NO_COLOR=1` and finds no escape sequence.
- [ ] `--help` of each command is a snapshot and every flag has a doc line.
- [ ] Every new error has a hint, a cause and the failing input.
- [ ] New tests copy the style of the nearest existing test and do not loop over snapshots.
- [ ] No new dependency and no new tool installed without explicit approval.

## Commands

- Rust: `cargo clippy --workspace --all-targets -- -D warnings`, `cargo fmt --check`, `cargo test`.
- TypeScript: `tsc --noEmit` and the project test runner (vitest or bun test). A lint rule for `no-console` and `no-process-exit` is a proposal that needs approval where eslint is not configured.
- Docs examples check: `python3 -I scripts/scuola/verifica-esempi.py docs/scuola/cli-strumenti.md`.

## Do not

- Do not mix data and progress messages on stdout.
- Do not hard-code `~/.tool` paths.
- Do not assert only `contains("ok")`.
- Do not catch an error just to print "failed".
