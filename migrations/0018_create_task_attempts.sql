-- Task-level attempts: a lease makes a second worker wait instead of running the same task twice.
-- `workflow_executions` already carries attempt and idempotency for workflows; tasks get their own.

CREATE TABLE IF NOT EXISTS task_attempts (
    id UUID PRIMARY KEY,
    task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    attempt INTEGER NOT NULL,
    worker TEXT,
    status TEXT NOT NULL CHECK (status IN ('running', 'done', 'failed', 'expired')),
    lease_expires_at TIMESTAMPTZ,
    heartbeat_at TIMESTAMPTZ,
    exit_code INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (task_id, attempt)
);

ALTER TABLE task_reviews ADD COLUMN IF NOT EXISTS reviewer_member_id UUID REFERENCES team_members(id);

CREATE INDEX IF NOT EXISTS idx_task_attempts_task ON task_attempts(task_id);
CREATE INDEX IF NOT EXISTS idx_task_attempts_lease ON task_attempts(lease_expires_at) WHERE status = 'running';
