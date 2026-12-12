-- T1: the three memory stores stay; `memories` gains the governance a store needs
-- before the Brain can learn from it: a status, a version, a reviewer, an update time.
-- Rows that exist become `approved` at version 1 through the defaults; rows created
-- by the API start as `draft` and are promoted by PATCH.

ALTER TABLE memories ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE memories ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE memories ADD COLUMN IF NOT EXISTS reviewer TEXT;
ALTER TABLE memories ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'memories_status_check'
    ) THEN
        ALTER TABLE memories ADD CONSTRAINT memories_status_check
            CHECK (status IN ('draft', 'approved', 'rejected'));
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_memories_project_status ON memories(project_id, status);
