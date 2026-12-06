import { homedir } from 'node:os';
import type { EngineeringVertical } from '../../shared/commandCenter';
import { SUBAGENT_TOOLS } from '../guards/usageCaps';

/** Verticals whose work is judging other work: they get the strongest model. */
const REVIEW_VERTICAL_IDS: ReadonlySet<string> = new Set(['v04-security', 'v09-code-review']);

/** The owner never wants this model family in a pane, whatever a profile asks for. */
const FORBIDDEN_MODEL = /fable/i;
/**
 * Only the three families the owner pays for (Opus, Sonnet, Haiku), as an alias or a full id. A denylist alone let
 * through aliases such as `default` or `best`, which the CLI resolves to whatever the account prefers, Fable included.
 */
const ALLOWED_MODEL = /^(?:sonnet|opus|haiku|claude-(?:sonnet|opus|haiku)-[0-9][0-9a-z.-]{0,40})$/;

/**
 * Rust and Postgres verticals: they do not compile on the PC. Their proof runs on soliso through
 * `prova-soliso.sh`, and a step counts as done only with a commit and a green proof (`remoteProof.ts`).
 */
const REMOTE_PROOF_VERTICAL_IDS: ReadonlySet<string> = new Set(['v02-backend', 'v06-database', 'v07-qa']);

/** The release vertical leads the single proof queue, ahead of corrections and normal work. */
export const RELEASE_VERTICAL_ID = 'v12-release';

/**
 * Panes that compile, test or deploy on the shared machine and so pass the machine gate and join the
 * single queue (`proofQueue.ts`). The release vertical deploys, so it is heavy too, even though it
 * does not carry a soliso proof label of its own.
 */
const HEAVY_VERTICAL_IDS: ReadonlySet<string> = new Set([...REMOTE_PROOF_VERTICAL_IDS, RELEASE_VERTICAL_ID]);

export function verticalNeedsRemoteProof(verticalId: string | undefined): boolean {
  return Boolean(verticalId && REMOTE_PROOF_VERTICAL_IDS.has(verticalId));
}

export function verticalIsHeavy(verticalId: string | undefined): boolean {
  return Boolean(verticalId && HEAVY_VERTICAL_IDS.has(verticalId));
}

export function verticalIsReview(verticalId: string | undefined): boolean {
  return Boolean(verticalId && REVIEW_VERTICAL_IDS.has(verticalId));
}

export const CODE_MODEL = 'sonnet';
export const REVIEW_MODEL = 'opus';

/**
 * Model alias for a Claude pane: Sonnet writes code, Opus reviews, nothing else is accepted.
 * A review vertical always gets Opus: a profile cannot hand the judgement to a weaker model.
 * Elsewhere an explicit request is honored only when it names an allowed family.
 */
export function selectClaudeModel(verticalId: string | undefined, requested?: string): string {
  if (verticalId && REVIEW_VERTICAL_IDS.has(verticalId)) return REVIEW_MODEL;
  const wanted = requested?.trim().toLowerCase();
  if (wanted && ALLOWED_MODEL.test(wanted) && !FORBIDDEN_MODEL.test(wanted)) return wanted;
  return CODE_MODEL;
}

/**
 * Commands a pane may run without asking, besides plain git: reading the mcpfs mounts with ls, cat and head
 * (the command guard checks every path stays inside the mount).
 * No generic rule for a script: pesante.sh lives in the worktree, which the agent can rewrite, and prova-soliso.sh
 * is approved only by the command guard, line by line, for the fixed proof commands (`scripts/commandGuard.mjs`).
 */
export function approvedCommandRules(home = homedir()): string[] {
  return ['ls', 'cat', 'head'].flatMap((tool) => [`Bash(${tool} ~/mcp:*)`, `Bash(${tool} ${home}/mcp:*)`]);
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
  guardSettingsPath?: string,
  /** G-TETTI: on a customer's plan the pane may not start subagents. */
  noSubagents = false,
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
    // Settings come from the owner's user file and the protected --settings file only. Project and local settings
    // live in the worktree (.claude/settings*.json), which the agent can edit: an allow rule or a hook written there
    // would outlive the guard.
    '--setting-sources',
    'user',
    // The PreToolUse hook that filters every Bash command lives in a file outside the worktree.
    ...(guardSettingsPath ? ['--settings', guardSettingsPath] : []),
    ...(noSubagents ? ['--disallowedTools', ...SUBAGENT_TOOLS] : []),
    '--allowedTools',
    'Bash(git status:*)',
    'Bash(git diff:*)',
    'Bash(git add:*)',
    'Bash(git commit:*)',
    'Bash(git log:*)',
    ...approvedCommandRules(),
  ];
}
