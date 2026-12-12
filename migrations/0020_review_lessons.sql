-- A lesson the engine writes from a failed cold review. A person writes a lesson; the review
-- recorder only proposes one. Four facts make the proposal reviewable and countable:
-- where it came from (`source`), what it is about (`rule`, `file_path`), how often the same
-- rule at the same file has come back (`occurrences`), and when a person approved it
-- (`approved_at`, `occurrences_at_approval`), which is what the effect metric needs.
--
-- `rule` and `file_path` are empty for a manual lesson and for a review that failed for an
-- infrastructure reason (no file to blame). The unique index is partial on purpose: manual
-- lessons must never collide with each other on the empty key.

ALTER TABLE lessons ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS rule TEXT NOT NULL DEFAULT '';
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS file_path TEXT NOT NULL DEFAULT '';
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS occurrences INTEGER NOT NULL DEFAULT 0;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS occurrences_at_approval INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS lessons_review_dedup_idx
    ON lessons (project_id, file_path, rule)
    WHERE source = 'review';

CREATE INDEX IF NOT EXISTS idx_lessons_project_source ON lessons (project_id, source);
