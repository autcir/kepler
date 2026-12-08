ALTER TABLE tasks
    ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_tasks_run_status_priority
    ON tasks (run_id, status, priority DESC, created_at ASC);
