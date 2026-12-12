# 0019: A migration merges on a mechanical gate, and only destroys data with the owner's word

- **Status:** Accepted
- **Date:** 2026-12-12
- **Amends:** `0014-one-maintainer-merge-rule.md`, point 3, for database migrations only

## Context

`0014` said migrations wait for a second pair of eyes: the diff goes in an issue and nothing merges
until someone answers. Point 4 of the same decision says that when no second maintainer account
exists, the author merges their own pull request. The repository is solo, so no one can answer.

The rule was therefore broken on the first occasion: PR `#68` carried migrations `0020` and `0021`,
opened at 12:45 and merged at 12:53 by its author, and the self-review did not mention the
exception. A rule that either freezes every migration forever or is broken without a trace protects
nobody. Decisions `0014` and `0018` were written to stop exactly this kind of quiet divergence.

## Decision

1. The migration gate is mechanical and must be green: the PostgreSQL 16 CI job applies every
   migration in `migrations/` from `0001` on an empty database and runs `verify-m3.sh` and
   `verify-k12-k20.sh` against it. A migration that does not apply, or that breaks a screen, does not
   merge.
2. The pull request body carries a migration note: what the migration adds, whether it is additive,
   whether it drops or rewrites data, and what happens to a database that already holds rows. The
   self-review lists every destructive statement by name.
3. A destructive migration does not merge without the owner's explicit yes in the pull request:
   `DROP TABLE`, `DROP COLUMN`, `DELETE`, an `UPDATE` that rewrites values, a type change that can
   lose them, or dropping a constraint the code relies on. This is the one migration case where a
   second person changes the outcome, and the owner is reachable.
4. `0014` keeps its point 3 unchanged for auth, payments, deploy and dependency changes. Only the
   migration clause is replaced by this decision.

## Consequences

- An additive migration (a new table, a new column with a default, a new index, a widened index
  predicate) merges as soon as the CI Postgres job is green and the note is written.
- Destructive work is separated from the feature that motivates it: the feature ships additive, and
  the removal ships later, with a yes on the record.
- `0022` is the first case: it adds `lesson_occurrences` and the `task_reviews.files` column, widens
  the dedup index, and deliberately leaves `lessons.occurrences` and
  `lessons.occurrences_at_approval` in place. Dropping them is a destructive migration of its own.
- The gate is only as good as the CI job. If `verify-m3.sh` stops applying all migrations, point 1
  is a sentence, not a check. The job runs `sqlx::migrate!` on a fresh database, which is the check.
