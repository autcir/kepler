CREATE TABLE organization_brain_entries (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('policy', 'standard', 'decision', 'lesson', 'context', 'runbook')),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'superseded', 'archived')),
    version INTEGER NOT NULL DEFAULT 1,
    supersedes_id UUID REFERENCES organization_brain_entries(id) ON DELETE SET NULL,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organization_brain_entry_versions (
    entry_id UUID NOT NULL REFERENCES organization_brain_entries(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (entry_id, version)
);

CREATE INDEX idx_organization_brain_entries_organization
    ON organization_brain_entries (organization_id, status, kind);

CREATE INDEX idx_organization_brain_entries_project
    ON organization_brain_entries (project_id)
    WHERE project_id IS NOT NULL;

CREATE INDEX idx_organization_brain_entry_versions_entry
    ON organization_brain_entry_versions (entry_id, version DESC);
