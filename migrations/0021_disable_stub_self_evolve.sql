-- The `daily-self-evolve` automation is a placeholder: `execute_automation` runs `sh -c echo`,
-- ignores the stored prompt and the cron, and records `triggered` without reading an exit code.
-- Until a real read-only order replaces that echo, the honest state is disabled. `ensure_default_self_evolve`
-- seeds new rows disabled; this disables the rows earlier versions left enabled.
UPDATE automations SET enabled = FALSE WHERE kind = 'daily_self_evolve';
