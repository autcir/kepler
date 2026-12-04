import type { EngineeringVertical } from '../../shared/commandCenter';

/** Verticals whose work is judging other work: they get the strongest model. */
const REVIEW_VERTICAL_IDS: ReadonlySet<string> = new Set(['v04-security', 'v09-code-review']);

/** The owner never wants this model family in a pane, whatever a profile asks for. */
const FORBIDDEN_MODEL = /fable/i;
const SAFE_MODEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export const CODE_MODEL = 'sonnet';
export const REVIEW_MODEL = 'opus';

/**
 * Model alias for a Claude pane: Sonnet writes code, Opus reviews, nothing else is accepted.
 * An explicit request is honored only when it is a safe alias and not a forbidden family.
 */
export function selectClaudeModel(verticalId: string | undefined, requested?: string): string {
  const wanted = requested?.trim();
  if (wanted && SAFE_MODEL.test(wanted) && !FORBIDDEN_MODEL.test(wanted) && wanted !== 'configured') return wanted;
  return verticalId && REVIEW_VERTICAL_IDS.has(verticalId) ? REVIEW_MODEL : CODE_MODEL;
}

/**
 * Extra CLI arguments appended after `--` to `herdr agent start`.
 * Claude panes run unattended inside a mission worktree: file edits and plain git are pre-approved,
 * everything else still asks, so a stuck pane shows up as awaiting input instead of acting freely.
 */
export function buildClaudeLaunchArgs(
  vertical: Pick<EngineeringVertical, 'id'> | undefined,
  requestedModel?: string,
  mcpConfigPath?: string,
): string[] {
  return [
    '--model',
    selectClaudeModel(vertical?.id, requestedModel),
    '--permission-mode',
    'acceptEdits',
    // Only the servers in Kepler's protected file load; a `.mcp.json` the agent (or the repo) carries is ignored,
    // so nothing is auto-approved and no approval dialog blocks the pane.
    ...(mcpConfigPath ? ['--mcp-config', mcpConfigPath] : []),
    '--strict-mcp-config',
    '--allowedTools',
    'Bash(git status:*)',
    'Bash(git diff:*)',
    'Bash(git add:*)',
    'Bash(git commit:*)',
    'Bash(git log:*)',
  ];
}
