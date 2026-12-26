-- What a conversation gave to the lead of a project, until its outcome is told there.
CREATE TABLE lead_requests (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    conversation_id TEXT NOT NULL,
    asked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    told_at TIMESTAMPTZ
);
CREATE INDEX lead_requests_open_idx ON lead_requests (project_id) WHERE told_at IS NULL;
