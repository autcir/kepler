import { defineSkill, type SkillSource, type SpecialistSkillSpec } from './define';
import type { AgentSkill } from '../../../shared/commandCenter';

const RUST_OWNER = 'V02 Backend Engineering';
const DB_OWNER = 'V06 Database & Data Engineering';

const src = (name: string, url: string, license: string, readOn: string, note?: string): SkillSource => ({ name, url, license, readOn, note });

const RUST_RELEASES = src('Rust releases and RELEASES.md', 'https://github.com/rust-lang/rust/releases', 'MIT OR Apache-2.0 (facts only)', '2026-12-04', 'Stable 1.100.1 of 2026-11-27.');
const CLIPPY = src('Clippy usage', 'https://doc.rust-lang.org/clippy/usage.html', 'MIT OR Apache-2.0 (facts only)', '2026-12-04');
const AXUM = src('axum releases', 'https://github.com/tokio-rs/axum/releases', 'MIT (facts only)', '2026-12-04', 'axum 0.8.9 of 2026-04-14.');
const TOKIO = src('tokio releases', 'https://github.com/tokio-rs/tokio/releases', 'MIT (facts only)', '2026-12-04', 'tokio 1.54.1 of 2026-10-21.');
const SQLX = src('sqlx CHANGELOG and CLI readme', 'https://github.com/launchbadge/sqlx', 'MIT OR Apache-2.0 (facts only)', '2026-12-04', 'sqlx 0.9.1 of 2026-11-17.');
const NEXTEST = src('cargo-nextest releases', 'https://github.com/nextest-rs/nextest/releases', 'Apache-2.0 OR MIT (facts only)', '2026-12-04');
const PG_RLS = src('PostgreSQL manual, row security policies', 'https://www.postgresql.org/docs/current/ddl-rowsecurity.html', 'PostgreSQL licence (facts only)', '2026-12-04');
const PG_ALTER = src('PostgreSQL manual, ALTER TABLE and CREATE INDEX', 'https://www.postgresql.org/docs/current/sql-altertable.html', 'PostgreSQL licence (facts only)', '2026-12-04');
const PG_TIMEOUT = src('PostgreSQL manual, client connection defaults', 'https://www.postgresql.org/docs/current/runtime-config-client.html', 'PostgreSQL licence (facts only)', '2026-12-04');
const PG_VERSIONS = src('PostgreSQL versioning policy', 'https://www.postgresql.org/support/versioning/', 'PostgreSQL licence (facts only)', '2026-12-04', 'PostgreSQL 19.0 of 2026-11-19; 18.7 and 17.12 current.');
const SQUAWK = src('Squawk', 'https://github.com/sbdchd/squawk', 'Apache-2.0 (facts only)', '2026-12-04', 'Squawk 2.74.0 of 2026-11-23.');
const PGVECTOR = src('pgvector readme', 'https://github.com/pgvector/pgvector', 'PostgreSQL licence (facts only)', '2026-12-04', 'Latest tag 0.8.7.');

const specs: SpecialistSkillSpec[] = [
  {
    slug: 'rust-backend-practice',
    name: 'Rust backend practice',
    category: 'backend',
    owner: RUST_OWNER,
    description: 'How to write async Rust services with axum and tokio: typed errors, no panics, bounded I/O, parameterised queries, small modules.',
    compatibility: ['V02', 'V09'],
    verificationCriteria: [
      'No unwrap, expect, panic, todo or unimplemented in production paths',
      'Every network call and every database wait has a timeout',
      'Every database query uses bound parameters',
    ],
    sources: [RUST_RELEASES, AXUM, TOKIO, SQLX],
    body: `
## Versions to know (read 2026-12-04, check the lockfile before you rely on them)
Rust stable is 1.100.1. axum 0.8.9 (MIT, minimum Rust 1.80). tokio 1.54.1, whose 1.54.0 raised the minimum Rust to 1.85. thiserror 2.0.x. Do not raise the pinned toolchain or the minimum version on your own: it is a coordination decision. If the repository pins an older one, write for that one.

## Rules
1. Errors: one typed error enum per domain with thiserror, returned as Result. The HTTP layer maps each variant to a status code in one place. A failure must never open access or hide the exception: unknown means refuse.
2. No unwrap, expect, panic, todo or unimplemented outside tests. Use the question mark, or handle the case.
3. Borrow before you clone. Take &str and &[u8] in function arguments. Return owned values only when the caller needs them.
4. Never hold a lock across an await. Never take a second connection from the pool while you hold the first one inside the same request: close the first, then open the second.
5. Every outgoing call (HTTP, database wait, process) has a timeout. Child processes use Command with explicit arguments, never a shell string.
6. Validate untrusted input at the edge with strong types and bounds. Handlers receive already-validated types.
7. Queries use bound parameters. Tenant scoping goes through the scoped connection helper of the repository, so row level security applies. Raw string building of SQL is forbidden.
8. The repository may use tokio-postgres rather than sqlx. If sqlx is adopted one day: commit the offline data folder, run the prepare check in the gate, and force offline mode in builds so a stray database address cannot change the result. Adopting it needs the owner's yes.
9. Modules are deep: a small public surface, the detail hidden. Early returns, shallow nesting, tables instead of long if chains. Comments say why, in one or two short lines.
10. Logs never contain secrets, tokens or personal data. Names of files of clients are counted, not printed.
11. Do not edit directories that are synced from upstream.

## When you add a dependency
Stop. A new crate needs the owner's yes. Ask with name, licence, cost (must be zero) and the reason. After approval run the supply chain checks of the skill supply-chain-checks.
`,
  },
  {
    slug: 'rust-test-and-lint-gate',
    name: 'Rust test and lint gate',
    category: 'testing',
    owner: RUST_OWNER,
    description: 'The checks a Rust change must pass before it is called done: format, clippy with warnings denied, pedantic only on new code, nextest on every crate touched.',
    compatibility: ['V02', 'V07', 'V09'],
    verificationCriteria: [
      'cargo fmt check, clippy with warnings denied and nextest of every touched crate are green',
      'The real command lines and their output are attached, not summarised',
    ],
    sources: [CLIPPY, NEXTEST, RUST_RELEASES],
    body: `
Run heavy commands the way the repository says (usually through its heavy-command wrapper, one at a time, low priority). Use a private target folder under the cache, never the temp folder.

## Commands
~~~sh
cargo fmt --all -- --check
CARGO_BUILD_WARNINGS=deny cargo clippy --workspace --all-targets --locked
cargo nextest run -p <crate> --no-fail-fast --locked
~~~
- Cargo can deny warnings with the build warnings setting or the environment variable above. It replaces the dash-D-warnings flag, which invalidates the cache. If the toolchain is too old for it, use the old flag.
- Format only your own files when other agents work in the tree: run rustfmt on those files, not on the whole crate.
- Run all the tests of every crate you touched, never only a filter. A test in the same crate often depends on your change in another way. Use no-fail-fast to see every failure at once.
- A test that covers concurrency runs with a timeout.
- A test never calls a public address on the internet.

## Pedantic lints
Pedantic is off by default and it has deliberate false positives. Turn it on only for new code: put a warn attribute for the pedantic group at the top of the new module or crate, and fix what it says. Do not turn it on for the whole workspace and do not edit old code just to silence it. Clippy has no switch for "only new files".

## Evidence
Say which commands ran, on which revision, with the counts (passed, failed, skipped). A green run on another revision is not evidence. After a commit, extract HEAD and check it compiles.
`,
  },
  {
    slug: 'postgres-rls-tenancy',
    name: 'Postgres row level security and tenants',
    category: 'data',
    owner: DB_OWNER,
    description: 'How to make tenant isolation real: enable and force row security, write policies with both clauses, and prove isolation with a role that is not the owner.',
    compatibility: ['V06', 'V04'],
    verificationCriteria: [
      'Every table holding tenant data has row security enabled and forced',
      'An isolation test runs as a non-owner role without bypass and tries read, insert, update and delete across tenants',
    ],
    sources: [PG_RLS],
    body: `
## Facts from the manual (current docs, read 2026-12-04)
- The owner of a table ignores its policies unless the table is altered with force row level security. Superusers and roles with bypass always ignore them.
- With row security enabled and no policy, no row is visible.
- Without a with-check clause the using clause is also used for writes. Write both on purpose.
- Permissive policies combine with OR. Restrictive policies combine with AND.
- Referential integrity checks ignore row security. A foreign key can show that a row exists in another tenant. Do not put secrets in key columns.
- A policy that runs a sub-select can leak under read committed when rows change at the same time. Prefer a simple column compare against the tenant setting.
- Setting row security to off makes a query fail instead of filtering.

## Rules
1. A new tenant table: create it, enable row security, force it, add a policy with using and with-check on the tenant column. All in one migration.
2. The application connects as a role that does not own the tables and has no bypass. Check this with the catalog before you trust any isolation test.
3. Tenant is set per transaction through the repository helper, never stored in a session variable that survives a pooled connection.
4. Tenant is not the same as client, brand or studio inside a tenant. Those are separated by filters in code: test them in the same tenant, with a neighbour and an archived record, not only across tenants.
5. Isolation test, always: as the app role, with tenant A set, read tenant B rows (expect none), insert a row for B (expect refusal), update and delete B rows (expect zero rows). Then the same operations for A succeed.
6. Lists that can be cut by a fixed limit say so in the answer or page properly.
7. Catalog audit query to keep in the gate: tables with row security enabled but not forced, and tables with tenant columns and no policy.

The repository may use a helper to enable row security. Count it before you say "all tables are covered".
`,
  },
  {
    slug: 'postgres-safe-migrations',
    name: 'Postgres safe migrations',
    category: 'data',
    owner: DB_OWNER,
    description: 'Write migrations that do not lock a live table, check them with Squawk, and rehearse them on a disposable copy of real data before they run anywhere.',
    compatibility: ['V06', 'V05', 'V12'],
    verificationCriteria: [
      'Squawk ran on every new migration and every exception has a written reason',
      'The migration ran on a disposable copy of production-shaped data and the row counts match before and after',
      'Rollback or forward-fix is written before the migration is merged',
    ],
    sources: [PG_ALTER, PG_TIMEOUT, SQUAWK, PG_VERSIONS],
    body: `
Postgres 19.0 was released on 2026-11-19. 18.7 and 17.12 are the current minors. The local server may be one minor behind: say which version you tested on.

## Lock rules
- Start every migration with a short lock timeout (for example 3 seconds) and a statement timeout. If it times out, retry later. Do not make the timeout longer. A lock timeout is useless when the statement timeout is equal or smaller.
- New constraint on a big table: add it as not valid, then validate it in a second step. Validation takes a light lock.
- Set not null: first add a validated check constraint, then set not null (the scan is skipped), then drop the check.
- New column with a constant default does not rewrite the table. A volatile default, an identity column or a generated stored column does: avoid them on large tables.
- New index on a live table: create it concurrently, in a migration file that does not run inside a transaction. If it fails it leaves an invalid index: look for it and rebuild. Not supported on partitioned tables as such.
- Dropping a column or renaming one breaks running code: use expand, then migrate, then contract in separate releases.
- Never write a destructive statement against data (drop, truncate, mass delete) without an approval tied to that exact statement.

## Check with Squawk (Apache-2.0, already installed here)
~~~sh
squawk --pg-version=18 --assume-in-transaction --reporter=json <migration files>
~~~
Rules that matter: concurrent index creation, constraint not valid, ban on dropping a column. An exception is written in the file as a squawk-ignore comment with the rule and the reason. A settings file may exclude rules for the whole repository: that is a decision for the owner.

## Rehearsal on real data
1. Make a disposable copy of the database (restore the last backup into a throwaway cluster, or use the repository test database script). Never run the rehearsal on live data.
2. Counts only: rows per table, before and after. Never print rows or names of clients.
3. Time it and note the longest lock you saw.
4. Run the migrations in order from the real baseline, not only the new one.
5. Check the catalog afterwards: invalid indexes, unvalidated constraints, tables with row security not forced.
6. Write the rollback, or write that the fix is forward only and why.
When a migration merges or switches off rows, count what it would take on every real node first. A name alone does not identify an organisation.
`,
  },
  {
    slug: 'postgres-pgvector',
    name: 'pgvector indexes and search',
    category: 'data',
    owner: DB_OWNER,
    description: 'Choose and tune vector indexes (HNSW first), build them after loading, and always record the parameters used.',
    compatibility: ['V06', 'V08'],
    verificationCriteria: [
      'The index type and its build and search parameters are written next to the query',
      'Search quality was measured on a fixed set of questions before and after a change',
    ],
    sources: [PGVECTOR],
    body: `
## Facts (readme of the latest tag, 0.8.7; read 2026-12-04)
- Supports Postgres 13 and later. The installed extension here is 0.8.7.
- HNSW is the default choice. Defaults: m 16, ef_construction 64, search setting ef_search 40. Iterative scan (strict order or relaxed order) helps when a filter removes many results.
- IVFFlat: lists about rows divided by 1000 up to one million rows, the square root of rows above. The probes setting starts near the square root of lists. Needs data before building.
- Build faster by loading first and indexing after, and by raising the maintenance memory and the parallel maintenance workers for the build only.
- Limits: the vector type up to 2000 dimensions. The half precision type can be indexed up to 4000.

## Rules
1. Create the index after the bulk load. Write m, ef_construction and ef_search where the query lives.
2. A filter by tenant and a vector search together: row security still applies. Check the plan and the results with a non-owner role. If results come back short, try iterative scan before you raise ef_search.
3. Measure before you tune: a fixed list of exact questions plus paraphrases, and a recall number. Change one parameter at a time.
4. A node without the embedding models writes memory without vectors (a warning in the log). Check the vector table count after every import.
5. Migrations that add vector columns or indexes follow the skill postgres-safe-migrations. Index builds are concurrent.
`,
  },
];

export function createRustPostgresSkills(timestamp: string): AgentSkill[] {
  return specs.map((spec) => defineSkill(spec, timestamp));
}
