CREATE TABLE agent_registrations (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    runtime TEXT NOT NULL CHECK (runtime IN ('claude_code', 'codex')),
    command TEXT NOT NULL,
    args JSONB NOT NULL DEFAULT '[]'::jsonb,
    env JSONB NOT NULL DEFAULT '{}'::jsonb,
    allowed_tools JSONB NOT NULL DEFAULT '[]'::jsonb,
    disallowed_tools JSONB NOT NULL DEFAULT '[]'::jsonb,
    model TEXT,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name)
);

CREATE INDEX idx_agent_registrations_organization
    ON agent_registrations (organization_id, enabled, name);

CREATE INDEX idx_agent_registrations_project
    ON agent_registrations (project_id)
    WHERE project_id IS NOT NULL;
