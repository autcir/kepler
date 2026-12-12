-- A project owns one team; the team owns immutable versions; a version owns its roster.
-- Decision 0015: a run pins a team version and never reads a later roster.

CREATE TABLE IF NOT EXISTS project_teams (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
    current_version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS team_versions (
    id UUID PRIMARY KEY,
    team_id UUID NOT NULL REFERENCES project_teams(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (team_id, version)
);

CREATE TABLE IF NOT EXISTS team_members (
    id UUID PRIMARY KEY,
    team_version_id UUID NOT NULL REFERENCES team_versions(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES agent_registrations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('coordinator', 'worker', 'reviewer', 'monitor')),
    vertical TEXT,
    budget_limit_cents BIGINT CHECK (budget_limit_cents IS NULL OR budget_limit_cents >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (team_version_id, agent_id, role)
);

ALTER TABLE runs ADD COLUMN IF NOT EXISTS team_version_id UUID REFERENCES team_versions(id);
ALTER TABLE runs ADD COLUMN IF NOT EXISTS budget_reserved_cents BIGINT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_project_teams_project ON project_teams(project_id);
CREATE INDEX IF NOT EXISTS idx_team_members_version ON team_members(team_version_id);

-- No project may exist without a team: every project gets version 1 with an empty roster.
WITH new_teams AS (
    INSERT INTO project_teams (id, organization_id, project_id, current_version, created_at, updated_at)
    SELECT gen_random_uuid(), p.organization_id, p.id, 1, now(), now()
    FROM projects p
    WHERE NOT EXISTS (
        SELECT 1 FROM project_teams t WHERE t.project_id = p.id
    )
    RETURNING id
)
INSERT INTO team_versions (id, team_id, version, note, created_at)
SELECT gen_random_uuid(), id, 1, 'backfilled by 0017', now() FROM new_teams;
