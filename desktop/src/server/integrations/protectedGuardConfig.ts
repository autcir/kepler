import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface GuardScope {
  /** The mission worktree: the only place a recursive delete is allowed. */
  worktree: string;
  /** A review pane never moves the branch. */
  review: boolean;
  /** Rust and Postgres verticals prove on soliso: cargo and friends are refused on the PC. */
  remoteHeavy: boolean;
  /** A customer's node: a SQL client there may print only counts, hashes and ids, never names (G-DATI-CLIENTI). */
  customerNode?: boolean;
  /** Commands the owner's rules forbid (KS-5): the guard blocks them with the lesson as the reason. */
  lessons?: Array<{ words: string[]; reason: string }>;
}

export interface ProtectedGuardConfig {
  /** Claude `--settings` file holding the PreToolUse hook. */
  settingsPath: string;
  scriptPath: string;
  lessonsPath?: string;
  sha256: string;
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const GUARD_SOURCE = fileURLToPath(new URL('../../../scripts/commandGuard.mjs', import.meta.url));

function digest(...parts: (string | Buffer)[]): string {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(part).update('\0');
  return hash.digest('hex');
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** The hook line Claude runs before every Bash command of the pane. */
export function buildGuardHookCommand(scriptPath: string, scope: GuardScope, mcpRoot: string, lessonsPath?: string): string {
  const flags = [scope.review ? '--review' : '', scope.remoteHeavy ? '--remote-heavy' : '', scope.customerNode ? '--customer-node' : '', ...(lessonsPath ? ['--lessons', shellQuote(lessonsPath)] : [])].filter(Boolean);
  return ['node', shellQuote(scriptPath), '--worktree', shellQuote(scope.worktree), '--mcp-root', shellQuote(mcpRoot), ...flags].join(' ');
}

function buildSettings(command: string): string {
  return JSON.stringify(
    { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command, timeout: 10 }] }] } },
    null,
    2,
  );
}

/**
 * Writes the command guard and the settings that register it outside the mission worktree
 * (`~/.vdo/guard/<session>/`, owner-only, read-only files), so the agent cannot edit what filters its commands.
 * Throws when the guard script cannot be read: a pane without the guard is not started.
 */
export function writeProtectedGuardConfig(
  sessionId: string,
  scope: GuardScope,
  baseDir = join(homedir(), '.vdo', 'guard'),
  mcpRoot = join(homedir(), 'mcp'),
): ProtectedGuardConfig {
  if (!SAFE_ID.test(sessionId)) throw new Error('Invalid session id for the command guard.');
  const dir = join(baseDir, sessionId);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
  const scriptPath = join(dir, 'command-guard.mjs');
  const settingsPath = join(dir, 'settings.json');
  for (const file of [scriptPath, settingsPath]) rmSync(file, { force: true });
  copyFileSync(GUARD_SOURCE, scriptPath);
  chmodSync(scriptPath, 0o400);
  let lessonsPath: string | undefined;
  let lessonsText = '';
  if (scope.lessons?.length) {
    lessonsPath = join(dir, 'lessons.json');
    rmSync(lessonsPath, { force: true });
    lessonsText = JSON.stringify(scope.lessons);
    writeFileSync(lessonsPath, lessonsText, { encoding: 'utf8', mode: 0o400 });
    chmodSync(lessonsPath, 0o400);
  }
  const settings = buildSettings(buildGuardHookCommand(scriptPath, scope, mcpRoot, lessonsPath));
  writeFileSync(settingsPath, settings, { encoding: 'utf8', mode: 0o400 });
  chmodSync(settingsPath, 0o400);
  return { settingsPath, scriptPath, lessonsPath, sha256: digest(readFileSync(scriptPath), settings, lessonsText) };
}

/** Deletes the per-session guard folder once the pane it filtered has finished. */
export function removeProtectedGuardConfig(sessionId: string, baseDir = join(homedir(), '.vdo', 'guard')): boolean {
  if (!SAFE_ID.test(sessionId)) throw new Error('Invalid session id for the command guard.');
  rmSync(join(baseDir, sessionId), { recursive: true, force: true });
  return true;
}

/** True only when both files on disk are byte-identical to what Kepler wrote. */
export function verifyProtectedGuardConfig(config: ProtectedGuardConfig): boolean {
  try {
    return (
      digest(
        readFileSync(config.scriptPath),
        readFileSync(config.settingsPath, 'utf8'),
        config.lessonsPath ? readFileSync(config.lessonsPath, 'utf8') : '',
      ) === config.sha256
    );
  } catch {
    return false;
  }
}
