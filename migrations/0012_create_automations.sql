CREATE TABLE IF NOT EXISTS automations (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('daily_self_evolve', 'knowledge_refresh', 'benchmark_loop', 'custom')),
    cron_expression TEXT NOT NULL,
    skill_slug TEXT,
    target_runtime TEXT NOT NULL DEFAULT 'generic_cli',
    working_directory TEXT,
    prompt TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_run_at TIMESTAMPTZ,
    last_status TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS idx_automations_enabled
    ON automations (enabled, last_run_at);
