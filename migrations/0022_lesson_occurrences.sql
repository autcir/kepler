-- The lesson counter was not idempotent: `record_review_lessons` incremented it on every call, so
-- re-processing the same review counted the same FAIL twice. An occurrence is now a row keyed by the
-- review that produced it; the primary key makes a replay a no-op, and the effect metric is computed
-- from the review instants instead of a counter that can drift.
--
-- This migration is additive. `0020` added `lessons.occurrences` and
-- `lessons.occurrences_at_approval`; the code no longer reads or writes them, and rows written in
-- the hours between `0020` and this migration carry a count that was wrong by construction (zero
-- occurrences here). They are left in place so nothing is destroyed without the owner's word; the
-- destructive `DROP COLUMN` waits for a migration of its own.

CREATE TABLE IF NOT EXISTS lesson_occurrences (
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    task_review_id UUID NOT NULL REFERENCES task_reviews(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (lesson_id, task_review_id)
);

CREATE INDEX IF NOT EXISTS idx_lesson_occurrences_review
    ON lesson_occurrences (task_review_id);

-- A review records the files the worker changed, so the effect denominator can be the reviews that
-- actually touched the lesson's file instead of every review of the project, which is diluted by
-- work on other files.
ALTER TABLE task_reviews ADD COLUMN IF NOT EXISTS files JSONB NOT NULL DEFAULT '[]'::jsonb;

-- A review that failed for an infrastructure reason is its own category: it has no file to blame and
-- must not be mixed with the code drafts, but it shares the dedup key.
DROP INDEX IF EXISTS lessons_review_dedup_idx;
CREATE UNIQUE INDEX IF NOT EXISTS lessons_review_dedup_idx
    ON lessons (project_id, file_path, rule)
    WHERE source IN ('review', 'review_infra');

COMMENT ON COLUMN lessons.occurrences IS
    'Legacy, superseded by lesson_occurrences in 0022. Not read or written by the code.';
COMMENT ON COLUMN lessons.occurrences_at_approval IS
    'Legacy, superseded by lesson_occurrences in 0022. Not read or written by the code.';
