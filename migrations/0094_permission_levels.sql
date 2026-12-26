-- How much Kepler does alone for a person: watch, ask, act or free. One row for a conversation, and one with an
-- empty conversation for the level a person starts from.
CREATE TABLE permission_levels (
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    conversation_id TEXT NOT NULL DEFAULT '',
    level TEXT NOT NULL CHECK (level IN ('watch', 'ask', 'act', 'free')),
    -- Where `free` goes back to, and when. Only a conversation can be free.
    level_before TEXT CHECK (level_before IN ('watch', 'ask', 'act')),
    free_until TIMESTAMPTZ,
    set_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (organization_id, user_id, conversation_id),
    CHECK ((level = 'free') = (free_until IS NOT NULL AND level_before IS NOT NULL)),
    CHECK (level <> 'free' OR conversation_id <> '')
);
