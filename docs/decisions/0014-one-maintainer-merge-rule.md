# 0014: One maintainer merges their own pull request after a recorded self-review

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

`CONTRIBUTING.md` said "Do not merge your own pull request; a reviewer runs the gate and decides."
The repository has one account. A pull request therefore waited for a review that could not happen,
and the work either stalled or the rule was broken without saying so. A review rule that nobody can
follow is worse than a rule that says what actually happens.

Two ways out were on the table: remove the obligation, or add a second account. A second account
needs an email and a 2FA device held by another person, and there is no second person: the repo is
solo.

## Decision

1. The gate is the CI run plus a diff that someone read. It is not a name in the review field.
2. The author merges their own pull request when the full gate is green in CI, the diff was read
   line by line, and the pull request body carries a self-review note: what was checked, what was
   not, and what could still break.
3. Auth, payments, database migrations, deploy and dependency changes keep a second pair of eyes:
   the diff goes in an issue and nothing merges until someone answers.
4. If a second maintainer account ever exists, that account approves and merges. Nobody approves
   their own pull request.

## Consequences

- No pull request waits on a reviewer who does not exist. The wait becomes a green CI and a written
  self-review, which is what was already happening, now recorded.
- The self-review note is the part that can rot: it is prose in the PR body, not a checkbox. A
  reviewer who is not there cannot catch a dishonest note, so the note's value is that it makes the
  author look at the diff once more and leaves a trace of what they saw.
- Risky changes still stop. The list in point 3 is short on purpose: those are the changes where a
  second person changes the outcome, and where waiting is cheap.
- The push still belongs to the owner: the author merges only after the CI is green, never before.
