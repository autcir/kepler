-- The scheduler used to say `triggered` for an `echo`. A run now records what actually happened
-- (`running`, `noop`, `triggered`, `failed`) and this column carries the sentence the order
-- produced, or why it did nothing, so the answer is visible instead of a status word with no reason.
--
-- Additive: one nullable column, no backfill, no rewrite.

ALTER TABLE automations ADD COLUMN IF NOT EXISTS last_result TEXT;

COMMENT ON COLUMN automations.last_status IS
    'running while claimed; noop when the order had nothing to propose; triggered when it produced a result; failed when the server could not honour it.';
