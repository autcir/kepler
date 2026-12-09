CREATE TABLE IF NOT EXISTS research_experiments (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    hypothesis TEXT NOT NULL,
    metric_name TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('minimize', 'maximize')),
    baseline_value DOUBLE PRECISION,
    candidate_value DOUBLE PRECISION,
    tests_passed BOOLEAN NOT NULL DEFAULT FALSE,
    decision TEXT NOT NULL CHECK (decision IN ('keep', 'discard', 'baseline_recorded', 'rejected_gate_failed')),
    duration_ms BIGINT NOT NULL DEFAULT 0,
    stdout_excerpt TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_research_experiments_org
    ON research_experiments (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS deep_research_reports (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    topic TEXT NOT NULL,
    questions JSONB NOT NULL DEFAULT '[]'::jsonb,
    sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    claims JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS creative_briefs (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    art_direction TEXT NOT NULL,
    target_routes JSONB NOT NULL DEFAULT '[]'::jsonb,
    stage TEXT NOT NULL DEFAULT 'brief',
    qa_report JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
