-- Why a workflow needs an owner's approval. An approval without a stated reason is refused by the
-- store, so the owner console always has something to show.
ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS approval_reason TEXT;
