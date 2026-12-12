# 0018: A failed review writes a draft lesson, a person makes it a rule

- **Status:** Accepted
- **Date:** 2026-12-12
- **Related:** `0015_create_task_reviews.sql` (reviews), `0019_memory_governance.sql` (status, version,
  reviewer), `orchestrator/review.rs` (the cold review)

## Context

Every run already ends in a cold review: a worker with read-only hands reads the diff and answers
`OK` or `FAIL <file>:<line> <why>`. The verdict is recorded on `task_reviews`. Nothing reads it back.

That leaves the system unable to learn from its own mistakes. It verifies, then forgets. The useful
loop is small and measured: an error is written down, a person approves the lesson, and the next
reviews show whether the same rule comes back less often. It is not self-modification: no code is
changed and nothing is merged without a person.

The reviewer's notes are model output, which is untrusted text. They may carry control characters,
markdown, links or a sentence addressed to another agent. A note is data about a defect, never an
instruction.

## Decision

1. A failed cold review writes one lesson per distinct `(file, rule)` with `source = 'review'` and
   `status = 'draft'`. The rule is the note with `<file>:<line>` removed, lowercased and capped at
   240 characters; the file is capped at 200; the evidence line at 1000. Control characters become
   spaces and runs of whitespace collapse, so a note is one clean line.
2. Dedup is `(project_id, file_path, rule)` through a unique index partial on `source = 'review'`.
   A repeat bumps `occurrences` and `last_seen_at` instead of writing a second row. Empty keys are
   allowed: a review that failed for an infrastructure reason has no file and says so in the rule.
3. A draft never reaches a prompt. The Brain search still returns only `verified` lessons, and
   `update_lesson_status` still refuses verification without a reviewer and a regression test.
   Approval records `approved_at` and freezes `occurrences_at_approval`.
4. `GET /api/v1/lessons/{lesson_id}/effect` answers whether the lesson holds: the occurrences and
   the number of project reviews before and after approval, and failures per review for each
   window. A window with no review reports `null`, not zero.
5. Manual lessons also start as `draft`. `pending` stays accepted for rows written before this
   change and for older clients.

## Consequences

- A noisy reviewer can open many drafts, but the dedup keeps one row per rule and file, and the
  counter makes the noise visible instead of silent.
- The lesson text is cleaned and capped but still untrusted. It is read by a person at approval
  time, which is the trust boundary.
- The effect metric uses project reviews as the denominator. It measures whether the rule is less
  frequent per review, not whether the project is better in absolute terms.
- This does not make `daily-self-evolve` honest. That automation still runs an echo, still ignores
  the cron, and still reports `triggered` for a failed worker; its own decision comes next.
