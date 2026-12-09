---
name: scuola-postgres-sql
description: Load when writing or reviewing Postgres SQL, migrations, plpgsql functions, RLS policies or SQL tests. Rules taken from ten reference repos (postgres, pgvector, supabase/postgres, supabase/splinter, pgroll, graphile-worker, pgmq, pgTAP, sqlfluff, strong_migrations).
---

# Postgres and SQL school

Full study with sources, counts and examples: `docs/scuola/postgres-sql.md`.
Counts are "N/10 reference repos use this". Follow the rules, then run the checklist.

## Rules

1. **Migrations are new files, forward only (6/10).** Never edit a migration that is on the main branch. Ordered name (timestamp or counter). Give it a `migrate:down` when the tool supports it. A migration that locks or rewrites rows starts with an explicit guard that aborts when it is unsafe.
2. **Bound every lock (4/10).** Set `lock_timeout` (`set local lock_timeout = '3s'`) before DDL on a live table. Retry with backoff on `lock_not_available` (SQLSTATE 55P03). Never wait unbounded.
3. **Repeatable DDL where it fits (4/10).** `create table if not exists`, `create or replace function`, `drop ... if exists`. Fresh install and upgrade path must give the same schema.
4. **`timestamptz` for time (5/10).** Never `timestamp` without time zone in our own schema. Use `bigint ... generated always as identity` for keys, not `serial`. Use `text` with a `check (length(...) <= n)`, not an invented `varchar(255)`. Use `numeric` for money.
5. **Constraints live in the database (5/10).** Primary key on every table, `unique`, `check`, foreign keys with an explicit `on delete`. Every foreign key has a covering index. If a foreign key is left out on purpose, write why in a comment.
6. **Pin `search_path` on every function (4/10).** `set search_path = pg_catalog, pg_temp`. A `security definer` function without it is a defect. Schema-qualify objects. `revoke execute ... from public` on privileged functions.
7. **RLS on every table in an exposed schema (4/10).** `enable row level security` in the same file as `create table`. Policies filter by owner. Never `using (true)` for update, delete or insert. Wrap `auth.uid()` and `current_setting()` as `(select ...)` so they run once.
8. **Comments say why (4/10).** Write the risk, trade-off or ordering constraint. Do not repeat the column name. Use `comment on table` for public objects. No decorative banners.
9. **SQL tests run on a real Postgres and roll back (6/10).** One test file per rule: `begin; ... rollback;`, show the defect, apply the fix, show it gone. Assert with `pgTAP` helpers or a stored expected output. Test hostile roles for every privileged function.
10. **Dynamic SQL uses `format` and parameters (4/10).** Identifiers with `%I`, values with `%L` or `$1`. Do not concatenate values with `||` inside `execute`; an internal identifier that must be concatenated gets a `-- safe: <reason>` comment.
11. **Slow operations have a safe form (3/10).** `create index concurrently` (outside a transaction), `add constraint ... not valid` then `validate constraint` in a later migration, backfill in batches (reference: 1000 rows), no `add column ... default <volatile>`, no `drop column`, `rename` or `alter column type` without a reviewed plan.

## Style

- One keyword case per repo, written in a `.sqlfluff` file. Lowercase for new code (supabase, splinter, graphile-worker use it).
- Indent 4 spaces, one clause per line, one column per line in `create table`.
- Name objects in `snake_case`, singular constraint and index names that say the table and columns.

## Checklist before delivery

- [ ] No existing migration file changed (`git diff --name-status origin/main`).
- [ ] No `timestamp` without time zone, `serial`, `money`, `char(n)` in new SQL.
- [ ] Each new index on an existing table is `concurrently`; each new constraint on one is `not valid` plus a later `validate`.
- [ ] Each `security definer` function sets `search_path`; each `execute` on external values uses `format`.
- [ ] Each new table in an exposed schema enables RLS and has a policy that filters.
- [ ] Each foreign key has an index; each table has a primary key.
- [ ] A test file with `rollback` covers the change; it ran on a disposable Postgres, never on live data.
- [ ] Comments explain why. `comment on table` for new public tables.

## Commands (no new tool needed)

- `grep -nEi "timestamp( |$)|serial|money" <new files>` for rule 4.
- `grep -nPi "create (unique )?index (?!concurrently)" <new files>` for rule 11.
- `grep -nEi "execute .*\|\|" <new files>` for rule 10.
- `python3 -I scripts/scuola/verifica-esempi.py docs/scuola/postgres-sql.md` checks that the school's own examples are verbatim.
- `sqlfluff lint` is a proposal and needs approval first (not installed).

## Never

- Run SQL from a downloaded repo. Read it only.
- Copy more than 15 lines from a reference repo, or copy from an AGPL, GPL or MPL one.
