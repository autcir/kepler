# V04 Security Review — Dependencies, RBAC and Credential Redaction

- **Mission**: V04 Security · Dependency & Policy Review
- **Branch**: `kepler/herdr-opencode-58700f-ap16`
- **Base commit**: `b379094146678e376d330ae0dff9ad6cc9de6a03`
- **Verified head**: the mission branch head that contains the §5 changes; later commits touch only this report.
- **Review date**: 2026-12-06
- **Scope**: dependency tree and lockfiles, RBAC boundaries of the HTTP API, credential redaction in logs, audit records, backups and errors.
- **Method**: OWASP Top 10:2025 checklist (`security-owasp-2025`), `security-supply-chain-checks`, `security-cold-review`, `security-agent-untrusted-input`. Repository content and tool output were treated as data.

## 1. Verdict

**Approve with fixes.** Six defects were found and fixed in this branch (R1, R2, R5, C1, C2, C3). Dependency findings are reported, not changed: a dependency or lockfile change needs the owner's approval, so the reviewer decides.

## 2. Dependency tree

### 2.1 Tools

| Tool | Command | Exit | Result |
| :--- | :--- | :--- | :--- |
| Bun | `bun install --frozen-lockfile` | 0 | 608 packages installed, 1 lifecycle script blocked (`bun pm untrusted`) |
| Bun Audit | `bun audit` | 1 | 24 advisories: 20 high, 4 moderate |
| Bun Audit (runtime) | `bun audit --prod` | 1 | 1 advisory: `ws@8.21.0` high |
| OSV-Scanner | — | NOT RUN | not installed |
| Trivy | — | NOT RUN | not installed |
| npm audit | — | NOT RUN | CI uses pnpm; no `package-lock.json` |
| gitleaks | `gitleaks dir . --redact` | 0 | no leaks in the working tree |

### 2.2 Advisories

`ws@8.21.0` (GHSA-37g9-w4hg-h9qr, high) is the only production-tree finding. It reaches the app through `@google/genai` (imported by `src/server/brain/llmStream.ts` and `src/server/storeCatalogRouter.ts`) and `convex`. The advisory is a memory-exhaustion DoS on WebSocket pong responses. Fixed in `ws >= 8.23.0`.

The remaining 23 advisories are build and packaging tooling reachable through `electron-builder` (not the BFF or renderer runtime):

- `tar@7.5.22/7.5.24`: 18 high advisories (extraction/symlink containment and DoS). Fixed only in `tar 8.x`, a major upgrade of `electron-builder`'s dependency.
- `minimatch` 5/9/10/3: 2 moderate advisories (ReDoS and `escape()` differential).
- `glob@7.2.3`: 1 moderate advisory (absolute `ignore` bypass).

### 2.3 Lockfile drift

The repository commits **both** `pnpm-lock.yaml` and `bun.lock`, and both are documented (`README` says `pnpm` or `bun`). They resolve different trees:

| Package | `pnpm-lock.yaml` (CI) | `bun.lock` |
| :--- | :--- | :--- |
| `convex` | 1.46.0 | 1.51.1 |
| `electron` | 45.5.0 | 45.6.1 |
| `tar` | 7.5.22 | 7.5.24 |

Two lockfiles mean two dependency trees from the same source. CI (`pnpm install --frozen-lockfile`) and a developer (`bun install`) can build and test different code. There is also no `packageManager` field in `package.json`.

**Recommendation (needs owner approval)**: keep one package manager, add `packageManager` to `package.json`, and add `ws: ^8.23.0` to the pnpm overrides in `pnpm-workspace.yaml` (and the Bun equivalent) so both trees pick up the fixed `ws`. `tar` needs an `electron-builder` upgrade, not an override. Nothing was changed here.

## 3. RBAC boundaries

Verified against `ROLE_PERMISSIONS` and the middleware on every route in `src/server/api.ts` and the mounted routers (`brain`, `workflows`, `governor`, `autonomous`, `webParity`, `storeCatalog`, `intelligence`):

- Auth is required before all mutations (`router.use(authenticate)` at `src/server/api.ts:808`); public routes are health, auth, and HMAC-verified webhooks only.
- Every core route carries an explicit permission: no route relied on a prefix or on the client to enforce a role.
- Project scoping (`canAccessProject`/`canAccessProjectId`) is applied on project-bound reads and writes; denied attempts append a `denied` audit event.
- Negative checks exist: `src/server/api.test.ts` exercises 403 for developer/reviewer/observer on projects, tasks, approvals, integrations, policies and audit logs, and IDOR attempts across projects.
- Denied audit records and audit details are redacted centrally in `CommandStore.appendAudit` (`src/server/store.ts:931`).

### Finding R1 — cross-user PTY access (fixed)

`webPtyManager` keyed terminal sessions by id only. Any authenticated user with `read` (including `observer`) could list every live shell, subscribe to another user's SSE stream, and read its scrollback (`src/server/execution/webParityRouter.ts:942-971`). Terminal output can contain credentials; `redactSecrets` does not catch every possible secret.

Fix: sessions now record `ownerUserId`; list, stream, input, resize and close require the same user. Internal eviction and idle reaping use a private `terminate`. Test: `src/server/execution/webPtyManager.test.ts`.

### Finding R2 — host workspace controls enabled on `0.0.0.0` (fixed)

`server.ts` treated `0.0.0.0` as a local bind host and enabled the host file editor, worktree operations, allowlisted shell and PTY for anyone who could reach the port. `0.0.0.0` is a match-any interface, not loopback.

Fix: `isLoopbackBindHost()` accepts only `127.0.0.0/8`, `localhost` and `::1`; `server.ts` enables host workspace only on loopback or with an explicit `KEPLER_ALLOW_HOST_WORKSPACE=true`, and logs a warning otherwise. The Electron worker path is unchanged (it still starts with host workspace enabled for the desktop user). Test: `src/server/security.test.ts`.

### Finding R3 — self-approval is not detectable (reported, not changed)

`Approval` has no `requestedByUserId`, and `POST /approvals/:id/decide` (`src/server/api.ts:2143`) does not compare requester and approver. A user with `approvals:decide` can approve their own request. This conflicts with the governance invariant "self-approval strictly blocked", but changing it would break the single-owner setup the desktop app supports. Product decision needed: store the requester and either block self-approval or require a second approver when one exists.

### Finding R4 — MCP install/probe is available to `docs:write` (reported, not changed)

`/store/mcp` install, update, probe and delete use `requirePerm('docs:write', 'store')` (`src/server/storeCatalogRouter.ts:140`). A `reviewer` (docs:write, no `runs:manage`) can install an MCP stdio server and probe it, which spawns an allowlisted executable (`npx`, `node`, `uvx`, `python3`, `docker`) as the server user. Shell metacharacters are blocked by `parseSafeStdioCommand`, but the executable still fetches and runs third-party package code. Recommendation: require `runs:manage` or `integrations:write` for stdio install/probe, or route it through the governor approval gate.

### Finding R5 — rate limits and login lockout trusted a spoofable header (fixed)

`clientIp()` (`src/server/api.ts:98`) returned the first `X-Forwarded-For` value whenever the header was present. The caller chooses that header, so every request could pick a fresh bucket for the general API limit, the `accept-invite`/`claim` limits and the login lockout (`login:<ip>:<email>`), defeating the 300-write/minute cap and the 5-failure lockout (OWASP A07 Authentication Failures).

Fix: key on `req.socket.remoteAddress` unless the deployment sets `AUTCIR_TRUST_PROXY=true`; with it on, take the rightmost hop, the address an appending proxy actually saw, never the client-supplied first entry. Documented in `.env.example`. Tests: `src/server/api.test.ts` "keys login lockout on the socket address so a spoofed X-Forwarded-For cannot reset it" (six wrong passwords with six different header values: five `401`, then `429`) and "honours X-Forwarded-For only when the deployment opts in to a trusted proxy".

## 4. Credential redaction and secret handling

Verified:

- AES-256-GCM vault with AAD binding (`integration:<id>`, `model_route:<id>`, `mcp_server:<id>`, `observability:otlp`); key from env or a `0600` key file.
- API responses expose `hasSecret`/`secretSource`, never the secret (`CommandStore.toPublicIntegration`).
- Audit details are redacted centrally; terminal buffers and worktree/shell output pass through `redactSecrets`.
- Session tokens are random 32-byte values stored hashed; cookies are `HttpOnly`, `SameSite=Lax`, `Secure` behind TLS.

### Finding C1 — sealed integration secrets in exported backups (fixed)

`exportBackupSnapshot()` spread `...this.state` and blanked `sealedModelSecrets`, `sealedMcpSecrets` and `otlpConfig`, but not `integrations[].sealedSecret`, although the comment and response claim "Never include ... sealed secrets". An operator backup therefore carried every sealed integration credential (ciphertext, but decryptable with the vault key file kept on the same host).

Fix: the backup maps integrations without `sealedSecret`. Test: `src/server/store.test.ts` sets a secret, asserts the field is absent and the serialized snapshot has neither the plaintext nor an `autcir-enc:v1:` blob.

### Finding C2 — redaction coverage gaps (fixed)

`REDACTION_PATTERNS` covered Bearer, GitHub PATs, `sk-` keys, Slack `xox*`, sealed blobs, URL query credentials and URL userinfo. It missed credentials the app actually uses or may relay from upstream errors:

- Google API keys (`AIza…`, used by `GEMINI_API_KEY` / Google SDK)
- AWS access key IDs (`AKIA`/`ASIA`)
- GitLab (`glpat-`) and npm (`npm_`) tokens
- JWTs (`eyJ…`)
- PEM private keys
- HTTP Basic credentials
- Slack incoming-webhook URLs
- JSON fields such as `"password"`, `"secret"`, `"token"`, `"apiKey"`, `"client_secret"`

Fix: patterns added in `src/server/security.ts`; positive/negative cases in `src/server/security.test.ts`.

A second defect in the same function came out of the regression probe: the trailing `\b` after a character class that includes `-` or `_` never closes a token whose last character is a separator. A Google key ending in `-` was not redacted, a JWT or `sk-` key ending in `-`/`_` kept its last character, and a Slack token with `_` or an npm token followed by `_` was left whole. The affected patterns now end with a negative lookahead `(?![A-Za-z0-9_-])`, the Slack class also accepts `_`, and a header rule redacts `x-api-key:`/`api-key:` values (the app sends `x-api-key` to the model gateway) plus Stripe `sk_live_`/`rk_live_` keys. Test: `src/server/security.test.ts` "redacts keys whose last character is a separator and header-style api keys". The old patterns failed this test; a manual probe over the same shapes now returns only the markers.

### Finding C3 — unredacted 500 responses (fixed)

The API error handler forwarded unknown errors to Express' default handler, which returns the message and stack. Errors from upstream calls can contain credentials. On the follow-up replay it also became clear that the first version of this fix turned client mistakes (unparsable JSON, body over the 1 MB limit, unsupported media type) into a generic `500`, losing the status the caller needs. The handler now keeps a declared `4xx` status with a fixed label (`Bad request`, `Payload too large`, `Unsupported media type`, `Request rejected`) and never quotes the parser message. Unknown errors return a generic `500 {"error":"Internal server error"}` and write a redacted message to the server log only.

### Finding C4 — weak passphrase accepted as vault key (reported, not changed)

`resolveEncryptionKey()` accepts any `AUTCIR_ENCRYPTION_KEY` that is not 64 hex or 32-byte base64 and derives the key with a single SHA-256, with no KDF. A short passphrase is brute-forceable. Recommendation: reject non-32-byte values or run them through a memory-hard KDF. Changing this would make existing vaults unreadable, so it needs a migration decision.

### Secret scan

- Working tree: `gitleaks dir . --redact` → **no leaks**.
- Git history at the base commit: one `generic-api-key` hit in `src/server/p0p1p2.test.ts:296` from commit `0e31b27`. It is a test webhook secret (`whsec_test_…`), not a live credential. The test now generates the value at runtime with `randomBytes`, so new commits and the PR range (`BASE..HEAD`) are clean. Rewriting old history is out of scope.

## 5. Files changed

| File | Change |
| :--- | :--- |
| `server.ts` | Host workspace only on loopback bind or explicit `KEPLER_ALLOW_HOST_WORKSPACE=true`; warning otherwise |
| `src/server/security.ts` | Loopback bind helper; expanded secret-redaction patterns with separator-safe boundaries and header keys |
| `src/server/store.ts` | Backup snapshot strips `integrations[].sealedSecret` |
| `src/server/api.ts` | Redacted error handler that keeps 4xx statuses; client IP from the socket unless `AUTCIR_TRUST_PROXY=true` |
| `src/server/execution/webPtyManager.ts` | Per-user PTY ownership; private terminate for reaping |
| `src/server/execution/webParityRouter.ts` | Pass the authenticated user to PTY operations |
| `.env.example` | `AUTCIR_TRUST_PROXY` declared for deployments behind a reverse proxy |
| `src/server/api.test.ts` | New: lockout not bypassable with a forged `X-Forwarded-For`; opt-in behaviour; 4xx kept for malformed and oversized bodies |
| `src/server/security.test.ts` | Redaction and loopback-bind tests |
| `src/server/store.test.ts` | Backup does not export sealed integration secrets |
| `src/server/execution/webPtyManager.test.ts` | New: cross-user PTY isolation |
| `src/server/p0p1p2.test.ts` | Webhook test secret generated at runtime |

## 6. Verification (this worktree)

Re-verified on the branch head after the changes in §5, with the counts below. The redaction follow-up `c46bdf4` was the last code revision of the first pass; the replay on the final head added the 4xx regression to the error handler, so the focused run has one more test than the 34 of `c46bdf4` and the server suite one more than 192. Earlier runs on `d5cbdef` gave 33 focused tests and 191 server tests. On the final head the focused tests, the server suite, both typechecks, the leak gate and both `bun audit` runs were executed with the results in the table; the install, `gitleaks` scans and the full-suite baseline were recorded earlier against the same source state plus the error-handler change.

| Check | Command | Exit | Result |
| :--- | :--- | :--- | :--- |
| Install | `bun install --frozen-lockfile` | 0 | 608 packages, 1 blocked lifecycle script |
| Focused tests | `vitest run src/server/security.test.ts src/server/store.test.ts src/server/execution/webPtyManager.test.ts src/server/api.test.ts src/server/p0p1p2.test.ts` | 0 | 5 files, 35 tests passed |
| Server suite | `vitest run src/server` | 0 | 31 files, 193 tests passed |
| Typecheck (node) | `tsc --noEmit -p tsconfig.node.json` | 0 | no errors |
| Typecheck (web) | `tsc --noEmit -p tsconfig.web.json` | 0 | no errors |
| Dependency audit | `bun audit` | 1 | 24 advisories (20 high, 4 moderate) |
| Runtime audit | `bun audit --prod` | 1 | 1 high (`ws`) |
| Secret scan (tree) | `gitleaks dir . --redact` | 0 | no leaks |
| Repository leak gate | `node scripts/leakcheck.mjs` | 0 | 1205 files pass the gitleaks scan |
| Secret scan (history) | `gitleaks detect` | 1 finding | historical test fixture, see §4 Secret scan |
| Full suite (baseline check) | `vitest run` | 1 | 114 failing files, all outside `src/server`: `src/renderer` (140), `convex` (106), `scripts` (4). Causes are `React is not defined`, missing mocked helpers and codegen fixtures — pre-existing this base commit, unrelated to these server-only changes. The touched area (`src/server`, 31 files) is fully green. |

Not run: OSV-Scanner and Trivy (not installed), `pnpm audit` (pnpm not installed in this environment), packaged Electron build and runtime browser QA (headless mission checkout). The full-repo suite has pre-existing failures outside the files changed here; they are recorded above so nobody mistakes them for regressions from this review.

## 7. Approval record

No destructive, secret, policy or production mutation was performed. Everything in this report is a local code change and local verification. Still needing a human decision: the dependency override for `ws`, the lockfile/package-manager consolidation, approval self-approval policy, MCP install permission, and the vault-key KDF migration. Publishing, merge and deployment stay with the reviewer.
