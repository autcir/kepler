CREATE TABLE IF NOT EXISTS knowledge_repositories (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    root_path TEXT NOT NULL,
    last_commit_sha TEXT,
    files_indexed INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'indexed',
    indexed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, root_path)
);

CREATE TABLE IF NOT EXISTS knowledge_nodes (
    id UUID PRIMARY KEY,
    repository_id UUID NOT NULL REFERENCES knowledge_repositories(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    node_key TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    start_line INTEGER NOT NULL,
    end_line INTEGER NOT NULL,
    language TEXT NOT NULL,
    commit_sha TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (repository_id, node_key)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_nodes_org_name
    ON knowledge_nodes (organization_id, name);

CREATE TABLE IF NOT EXISTS knowledge_edges (
    id UUID PRIMARY KEY,
    repository_id UUID NOT NULL REFERENCES knowledge_repositories(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    source_key TEXT NOT NULL,
    target_key TEXT NOT NULL,
    relation TEXT NOT NULL,
    confidence_kind TEXT NOT NULL CHECK (confidence_kind IN ('extracted', 'inferred')),
    confidence_score REAL NOT NULL,
    evidence_file TEXT NOT NULL,
    evidence_line INTEGER NOT NULL,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_edges_repo_src
    ON knowledge_edges (repository_id, source_key);

CREATE INDEX IF NOT EXISTS idx_knowledge_edges_repo_tgt
    ON knowledge_edges (repository_id, target_key);
