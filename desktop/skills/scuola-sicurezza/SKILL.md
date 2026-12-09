---
name: scuola-sicurezza
description: Load when writing or reviewing code that reads untrusted input, handles secrets, tokens or sessions, spawns processes, uses unsafe Rust, or edits CI workflows and dependency policy (Rust and TypeScript). Rules distilled from rustls, RustCrypto, rustsec, cargo-deny, sudo-rs, jose, helmet, better-auth and fastify.
---

# Security school (Rust and TypeScript)

Full study with sources and licenses: `docs/scuola/sicurezza.md`. Each rule below has the number of repos (out of 10) that follow it. Do not install tools; use what is already on the machine (clippy, rustfmt, cargo-deny, gitleaks, rg, tsc, bun, npm).

## Rules

1. **unsafe is the exception (Rust, 5/10 forbid it, 4/10 require SAFETY).**
   - Default to `#![forbid(unsafe_code)]` or `-Dunsafe_code`.
   - Every `unsafe` block gets a `// SAFETY:` comment stating the invariant. Enable `clippy::undocumented_unsafe_blocks`.
   - Prefer the safe call (`from_utf8`) over the unchecked one.
2. **Secrets get their own type (Rust, 4/10).**
   - A key, token or password is not a plain `String` or `Vec<u8>`.
   - Wipe it on `Drop` (`zeroize`, or volatile writes plus a fence). Write `Debug` by hand so it never prints the value.
   - Converting secret to public needs a named function that says why.
3. **Compare secrets in constant time (5/10).**
   - Never use `==` on tokens, tags, signatures or hashes. Use `subtle` or `ctutils` in Rust, `timingSafeEqual` or a constant-time helper in TypeScript.
4. **Dangerous options are named dangerous (4/10).**
   - The default is safe. Turning off verification, CSRF or origin checks needs a name such as `dangerous` or `dangerously...`, lives in a separate block, and carries a comment on why.
5. **Every untrusted input has a limit (5/10).**
   - Put the limit in a named constant with one line on why that value.
   - Check `content-length` and sizes before allocating or parsing. Bound counts too (iterations, nesting, decompressed size).
6. **Validate at the boundary and reject by allowlist (6/10).**
   - Parse into a strong type (Zod, serde with `deny_unknown_fields`, a newtype). Unknown fields, URL schemes outside the list, `..` in paths and non-printable characters fail the request.
   - Never "repair" input. Never take the algorithm from the token header; pass an explicit `algorithms` list.
7. **Processes: program plus arguments, never a shell (Rust 5/10).**
   - `Command::new("git").arg("clone").arg("--").arg(url)`. No `sh -c` with data, no `exec(string)`, no `shell: true`.
   - Put `--` before any value that comes from outside.
8. **Errors have stable codes and leak nothing (4/10).**
   - Messages carry no secrets, tokens or internal paths.
   - One message for "unknown user" and "wrong password". One error for every decryption or tag failure.
9. **Every security rule has a test that proves rejection (10/10).**
   - Name it by what it rejects: `rejects_short_random`, `..._too_long`, `..._invalid`. Test the boundary values.
10. **CI is least privilege (8/10 permissions, 6/10 pinned).**
    - `permissions: {}` at the top of each workflow, grants per job.
    - Third-party actions pinned to a 40-character SHA with the version in a comment. `persist-credentials: false` on checkout.
11. **Dependencies are checked and updated by a bot (8/10 and 9/10).**
    - Commit the lockfile and use it in CI (`--locked`, `npm ci`, `--frozen-lockfile`).
    - Run `cargo deny check` (licenses, advisories, bans with a reason) and a bot such as Dependabot.
12. **`SECURITY.md` with a private channel (9/10).** Say not to open a public issue, give an address or the GitHub security page, list what a report should contain and which versions get fixes.

## Checklist before you hand over code

- [ ] No `unsafe` without `// SAFETY:`; no `unwrap` or `expect` on external data.
- [ ] Secret types wipe on drop and do not derive `Debug` blindly.
- [ ] No `==` on secrets; no secret in logs, errors or URLs.
- [ ] Every body, header, field and count from outside has a limit and a schema.
- [ ] No shell string; `--` before external values.
- [ ] Redirect URLs, file paths and env vars go through an allowlist.
- [ ] A rejection test exists for each new check.
- [ ] Workflows: `permissions`, SHA pins, `persist-credentials: false`.
- [ ] `gitleaks` is clean; no secret in files, commits or fixtures.

## Commands

```sh
cargo clippy --all-targets -- -D warnings -D clippy::undocumented_unsafe_blocks -D clippy::unwrap_used
cargo deny check
gitleaks git . --pre-commit --staged --no-banner --redact
rg -n 'Command::new\("(sh|bash)"\)|shell: *true|rejectUnauthorized: *false|verify: *false' -g '!**/tests/**'
rg -n 'uses: [^ ]+@(v?[0-9]|main|master)' .github/workflows   # then exclude 40-hex SHAs by eye
```

Needs approval from the owner before use (not installed): `cargo-audit`, `cargo-vet`, `cargo-fuzz`, `zizmor`, `semgrep`.

## When the school is silent

Fuzzing (2/10), cookie flags (1/10) and path traversal filters (1/10) are not school rules because fewer than 3 repos show them. Apply the OWASP guidance and say so in the review.
