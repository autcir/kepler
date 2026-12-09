ALTER TABLE agent_registrations
    DROP CONSTRAINT IF EXISTS agent_registrations_runtime_check;

ALTER TABLE agent_registrations
    ADD CONSTRAINT agent_registrations_runtime_check
    CHECK (runtime IN (
        'claude_code',
        'codex',
        'gemini_cli',
        'opencode',
        'qwen_code',
        'cursor',
        'aider',
        'antigravity',
        'generic_cli'
    ));

CREATE TABLE IF NOT EXISTS agent_sessions (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    run_id UUID REFERENCES runs(id) ON DELETE SET NULL,
    task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
    agent_registration_id UUID REFERENCES agent_registrations(id) ON DELETE SET NULL,
    runtime TEXT NOT NULL,
    program TEXT NOT NULL,
    args JSONB NOT NULL DEFAULT '[]'::jsonb,
    working_directory TEXT,
    status TEXT NOT NULL CHECK (status IN (
        'running',
        'completed',
        'failed',
        'interrupted',
        'timed_out',
        'terminated'
    )),
    pid INTEGER,
    native_session_id TEXT,
    exit_code INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ,
    last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_sessions_org_status
    ON agent_sessions (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_agent_sessions_run
    ON agent_sessions (run_id)
    WHERE run_id IS NOT NULL;
