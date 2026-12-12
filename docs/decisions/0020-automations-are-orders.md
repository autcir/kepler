# 0020: An automation is a scheduled order with a visible outcome

- **Status:** Accepted
- **Date:** 2026-12-12
- **Related:** `0012_create_automations.sql`, `0021_disable_stub_self_evolve.sql`,
  `0023_automation_outcomes.sql`, `0018-lessons-from-reviews.md`

## Context

The scheduler in `0012` stored a cron expression and a prompt and never read either.
`execute_automation` ran `sh -c 'echo "kepler-automation:…"'`, recorded `triggered` regardless of
what happened, and `due_automations` treated `last_run_at` as a plain 24-hour interval. There was no
lock: two schedulers could run the same row, and `LIMIT 10` silently dropped the rest.

`0021` disabled the seeded `daily-self-evolve` row so the lie was not visible by default. That fixed
the appearance, not the scheduler. Any automation a person created still ran the same echo and still
reported success.

## Decision

1. The scheduler reads the `cron_expression` it stores: five fields, minute granularity, `*`, `n`,
   `a-b`, `*/s`, `a-b/s`, comma lists, Sunday as `0` or `7`, and the classic rule that day-of-month
   and day-of-week are alternatives when both are restricted. A malformed expression is not guessed:
   the row is marked `failed` with the parse error in `last_result`.
2. A run is due on a matching minute and at most once per minute, compared against the review-time
   `last_run_at`. A minute missed while the server was down is not replayed; the next matching minute
   runs.
3. A row is claimed inside a transaction with `SELECT … FOR UPDATE SKIP LOCKED` and a conditional
   `UPDATE`. Two schedulers cannot run the same row in the same minute: the loser affects zero rows.
   A row left `running` for 30 minutes is treated as abandoned and reclaimed.
4. A run records what actually happened. `running` is the claim. `noop` means the order ran and had
   nothing to propose. `triggered` means it produced a result. `failed` means no order exists for the
   kind, or the server could not honour it. `last_result` carries the sentence, so a status word is
   never the whole answer.
5. The daily order is a server constant (`DAILY_ORDER_PROMPT`) and cannot be edited through the API.
   It is read-only: it counts open review drafts, the rules seen more than once, and the reviews that
   failed in the last 24 hours, and writes that sentence. It changes no code, no lesson status and no
   merge.
6. The kinds the API accepts are `daily_self_evolve`, `knowledge_refresh` and `benchmark_loop`.
   `custom` remains in the schema only for rows written before this decision, and a run of an
   unsupported kind is `failed`, not a silent success.
7. The seeded `daily-self-evolve` row stays disabled (`0021`). Enabling it is a person's decision, and
   on-demand `POST /api/v1/automations/{id}/run` still works while it is disabled.

## Consequences

- The dashboard can tell "nothing to do" from "it broke" from "it produced something", and the reason
  is in the row, not only in the logs.
- The order is still a report. It does not put a verified lesson into a worker's mandate, and it does
  not propose a code change. That is the next step and it needs its own decision.
- `knowledge_refresh` and `benchmark_loop` can be created but always answer `failed` until an order is
  registered. That is the honest state; the alternative was another echo.
- A crashed run stays `running` until the next tick, at most 30 minutes later for a matching minute.
  For a daily order that is acceptable and visible.
- No new dependency: the cron parser is about 150 lines with its own tests.
