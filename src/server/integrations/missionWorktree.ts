import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, rmdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import type { HerdrDiffFileSummary, HerdrDiffSummary } from '../../shared/commandCenter';
import { type ApplyPreview, parseNameStatus, previewApply } from '../guards/publishDiff';
import { redactSecrets } from '../security';

const execFileAsync = promisify(execFile);

// The agent writes inside the worktree; if it points the worktree's .git at a directory of its own, that config
// would run programs here as the Kepler user. Hooks and the fsmonitor hook never run from these calls.
const SAFE_GIT_CONFIG = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false'];

function git(cwd: string, args: string[]): string {
  return execFileSync('git', [...SAFE_GIT_CONFIG, '-C', cwd, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 15_000,
  }).trim();
}

async function gitAsync(cwd: string, args: string[], timeoutMs = 20_000): Promise<string> {
  const { stdout } = await execFileAsync('git', [...SAFE_GIT_CONFIG, '-C', cwd, ...args], {
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 4 * 1024 * 1024,
  });
  return stdout.trim();
}

function assertMissionWorktreeBoundary(workingDirectory: string): string {
  const root = realpathSync(join(homedir(), '.vdo', 'worktrees'));
  const checkout = realpathSync(workingDirectory);
  const local = relative(root, checkout).split(sep);
  if (local.length !== 2 || !/^mission-[A-Za-z0-9_-]+$/.test(local[0]) || local[1] !== 'repo') {
    throw new Error('This directory is outside Kepler mission worktrees.');
  }
  return checkout;
}

export function createMissionWorktree(repositoryPath: string, missionSlug?: string) {
  const repository = git(repositoryPath, ['rev-parse', '--show-toplevel']);
  const baseCommitSha = git(repository, ['rev-parse', '--verify', 'HEAD^{commit}']);
  const baseBranch = git(repository, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const root = join(homedir(), '.vdo', 'worktrees');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const directory = mkdtempSync(join(root, 'mission-'));
  const workingDirectory = join(directory, 'repo');

  const suffix = (missionSlug || directory.split(sep).pop() || 'run')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  let branchName = `kepler/${suffix}-${Date.now().toString(36).slice(-4)}`;

  try {
    try {
      git(repository, ['worktree', 'add', '-b', branchName, '--', workingDirectory, baseCommitSha]);
    } catch {
      branchName = '';
      git(repository, ['worktree', 'add', '--detach', '--', workingDirectory, baseCommitSha]);
    }
  } catch (error) {
    try {
      rmdirSync(directory);
    } catch {
      /* Preserve any partial checkout for recovery. */
    }
    throw error;
  }

  return {
    workingDirectory,
    repositoryRoot: repository,
    baseCommitSha,
    branch: baseBranch,
    branchName: branchName || undefined,
    removeIfClean() {
      try {
        git(repository, ['worktree', 'remove', '--', workingDirectory]);
        if (branchName) {
          try {
            git(repository, ['branch', '-d', branchName]);
          } catch {
            // Keep branch if it has unmerged commits
          }
        }
        rmdirSync(directory);
      } catch {
        // A worktree with local changes remains available for review.
      }
    },
  };
}

/** True when the checkout holds at least one commit on top of the base the mission started from. */
export function hasCommitsSince(workingDirectory: string, baseCommitSha: string): boolean {
  try {
    if (!/^[0-9a-f]{7,64}$/i.test(baseCommitSha)) return false;
    const count = git(workingDirectory, ['rev-list', '--count', `${baseCommitSha}..HEAD`]);
    return Number.parseInt(count, 10) > 0;
  } catch {
    return false;
  }
}

/** Full SHA of the commit the checkout is on, or undefined when it cannot be read. */
export function headCommitSha(workingDirectory: string): string | undefined {
  try {
    const sha = git(workingDirectory, ['rev-parse', '--verify', 'HEAD^{commit}']);
    return /^[0-9a-f]{40,64}$/i.test(sha) ? sha : undefined;
  } catch {
    return undefined;
  }
}

export interface MissionWorktreeCleanup {
  removed: boolean;
  detail: string;
}

/**
 * Removes a mission worktree once its step is finished. The step's commit lives in its branch, so the
 * checkout is no longer needed; a worktree with uncommitted files is kept so no work is lost.
 * Outside `~/.vdo/worktrees` nothing is touched.
 */
export function cleanupMissionWorktree(workingDirectory: string): MissionWorktreeCleanup {
  let checkout: string;
  try {
    checkout = assertMissionWorktreeBoundary(workingDirectory);
  } catch {
    return { removed: false, detail: 'Not a Kepler mission worktree; nothing to clean.' };
  }
  try {
    const status = git(checkout, ['status', '--porcelain=v1', '--untracked-files=normal'])
      .split('\n')
      .filter((line) => line.trim().length > 0);
    const keplerOwned = (line: string) => {
      const path = line.slice(3).trim();
      return path === '.kepler/' || path === '.kepler' || path === '.mcp.json';
    };
    if (status.length > 0 && !status.every(keplerOwned)) {
      return { removed: false, detail: 'The worktree has uncommitted files and is kept for review.' };
    }
    // Kepler's own materialized context (`.kepler/`, `.mcp.json`) is disposable once the step closes.
    for (const path of ['.kepler', '.mcp.json']) rmSync(join(checkout, path), { recursive: true, force: true });
    git(checkout, ['worktree', 'remove', '--', checkout]);
    try {
      rmdirSync(dirname(checkout));
    } catch {
      /* Leave any unrelated files in the parent intact. */
    }
    return { removed: true, detail: 'Removed the finished mission worktree.' };
  } catch (error) {
    return {
      removed: false,
      detail: `Could not remove the mission worktree: ${error instanceof Error ? error.message : 'unknown error'}`,
    };
  }
}

export function removeCleanMissionWorktree(workingDirectory: string, baseCommitSha: string): void {
  const checkout = assertMissionWorktreeBoundary(workingDirectory);
  const status = inspectMissionDiff(checkout, baseCommitSha);
  if (status.currentCommitSha !== baseCommitSha || status.status) {
    throw new Error('The worktree has local files or commits. Keep it until they are reviewed.');
  }
  git(checkout, ['worktree', 'remove', '--', checkout]);
  try {
    rmdirSync(dirname(checkout));
  } catch {
    /* Leave any unrelated files in the parent intact. */
  }
}

export function inspectMissionDiff(workingDirectory: string, baseCommitSha: string) {
  const currentCommitSha = git(workingDirectory, ['rev-parse', 'HEAD']);
  const status = git(workingDirectory, ['status', '--porcelain=v1', '--untracked-files=normal']);
  const trackedDiff = git(workingDirectory, [
    '--no-pager',
    'diff',
    '--no-ext-diff',
    '--no-textconv',
    '--stat',
    baseCommitSha,
    '--',
  ]);
  const diffCheck = spawnSync(
    'git',
    [...SAFE_GIT_CONFIG, '-C', workingDirectory, 'diff', '--no-ext-diff', '--no-textconv', '--check', baseCommitSha, '--'],
    {
      encoding: 'utf8',
      timeout: 15_000,
    },
  );
  return { currentCommitSha, status, trackedDiff, diffCheckExitCode: diffCheck.status };
}

export async function getMissionFullDiff(
  sessionId: string,
  workingDirectory: string,
  baseCommitSha?: string,
  branchName?: string,
): Promise<HerdrDiffSummary> {
  const currentCommitSha = await gitAsync(workingDirectory, ['rev-parse', 'HEAD']).catch(() => undefined);
  const ref = baseCommitSha || 'HEAD';
  const [statusOut, numstatOut, diffOut] = await Promise.all([
    gitAsync(workingDirectory, ['status', '--porcelain=v1', '--untracked-files=normal']).catch(() => ''),
    gitAsync(workingDirectory, ['--no-pager', 'diff', '--numstat', ref, '--']).catch(() => ''),
    gitAsync(workingDirectory, ['--no-pager', 'diff', '--no-ext-diff', '--no-textconv', ref, '--']).catch(() => ''),
  ]);

  const filesMap = new Map<string, HerdrDiffFileSummary>();
  for (const line of numstatOut.split(/\r?\n/)) {
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const additions = parts[0] === '-' ? 0 : Number(parts[0]) || 0;
    const deletions = parts[1] === '-' ? 0 : Number(parts[1]) || 0;
    const path = parts.slice(2).join('\t').trim();
    if (!path) continue;
    filesMap.set(path, { path, status: 'M', additions, deletions });
  }
  for (const line of statusOut.split(/\r?\n/)) {
    if (line.length < 4) continue;
    const st = line.slice(0, 2).trim() || 'M';
    const path = line.slice(3).trim();
    if (!path) continue;
    const existing = filesMap.get(path);
    if (existing) {
      existing.status = st;
    } else {
      filesMap.set(path, { path, status: st, additions: 0, deletions: 0 });
    }
  }

  const files = Array.from(filesMap.values()).slice(0, 120);
  const diffText = redactSecrets(diffOut).slice(0, 60_000);
  const clean = files.length === 0 && (!baseCommitSha || currentCommitSha === baseCommitSha);

  return {
    sessionId,
    branchName,
    baseCommitSha,
    currentCommitSha,
    files,
    diffText,
    clean,
  };
}

export async function commitMissionWorktree(
  workingDirectory: string,
  message: string,
  authorName = 'Kepler Engineer',
  authorEmail = 'kepler@local',
): Promise<{ ok: boolean; commitSha?: string; detail: string }> {
  const safeMessage = message.trim().replace(/[\0]/g, '').slice(0, 300);
  if (safeMessage.length < 3) {
    return { ok: false, detail: 'Commit message must be at least 3 characters.' };
  }
  try {
    await gitAsync(workingDirectory, ['add', '-A']);
    const staged = await gitAsync(workingDirectory, ['diff', '--cached', '--name-only']);
    if (!staged) {
      return { ok: false, detail: 'No modified or untracked files to commit in mission worktree.' };
    }
    await gitAsync(workingDirectory, [
      '-c',
      `user.name=${authorName.slice(0, 80)}`,
      '-c',
      `user.email=${authorEmail.slice(0, 120)}`,
      'commit',
      '-m',
      safeMessage,
    ]);
    const commitSha = await gitAsync(workingDirectory, ['rev-parse', 'HEAD']);
    return { ok: true, commitSha, detail: `Committed mission changes at ${commitSha.slice(0, 8)}.` };
  } catch (err) {
    return {
      ok: false,
      detail: redactSecrets(err instanceof Error ? err.message : 'Failed to commit worktree changes.'),
    };
  }
}

/**
 * G-PUBBLICA: what applying a mission branch would change in its base branch, file by file, before anything is merged.
 * The three-dot form compares the branch with its merge base, so only the mission's own work is listed.
 */
export async function previewMissionApply(
  workingDirectory: string,
  branchName: string,
  baseBranch: string,
): Promise<{ ok: true; preview: ApplyPreview } | { ok: false; detail: string }> {
  if (!/^[a-zA-Z0-9._/-]{1,120}$/.test(branchName) || !/^[a-zA-Z0-9._/-]{1,120}$/.test(baseBranch)) {
    return { ok: false, detail: 'Invalid branch name.' };
  }
  try {
    const out = await gitAsync(workingDirectory, ['--no-pager', 'diff', '--name-status', '--no-renames', `${baseBranch}...${branchName}`, '--']);
    return { ok: true, preview: previewApply(parseNameStatus(out)) };
  } catch (err) {
    return { ok: false, detail: redactSecrets(err instanceof Error ? err.message : 'Could not compare the branch with its base.') };
  }
}

export async function applyMissionToBaseBranch(
  workingDirectory: string,
  branchName: string,
  baseBranch: string,
): Promise<{ ok: boolean; commitSha?: string; detail: string }> {
  if (!/^[a-zA-Z0-9._/-]{1,120}$/.test(branchName) || !/^[a-zA-Z0-9._/-]{1,120}$/.test(baseBranch)) {
    return { ok: false, detail: 'Invalid branch name.' };
  }
  try {
    const commonDir = await gitAsync(workingDirectory, ['rev-parse', '--git-common-dir']);
    const repoRoot = dirname(commonDir);
    const currentBranch = await gitAsync(repoRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);
    if (currentBranch !== baseBranch) {
      await gitAsync(repoRoot, ['checkout', baseBranch]);
    }
    await gitAsync(repoRoot, ['merge', '--no-ff', branchName, '-m', `Merge mission branch ${branchName}`]);
    const commitSha = await gitAsync(repoRoot, ['rev-parse', 'HEAD']);
    return { ok: true, commitSha, detail: `Merged "${branchName}" into "${baseBranch}" (${commitSha.slice(0, 8)}).` };
  } catch (err) {
    return {
      ok: false,
      detail: redactSecrets(err instanceof Error ? err.message : 'Merge failed — resolve conflicts manually in the worktree.'),
    };
  }
}

export async function pushMissionBranch(
  workingDirectory: string,
  branchName: string,
): Promise<{ ok: boolean; detail: string }> {
  if (!/^[a-zA-Z0-9._/-]{1,120}$/.test(branchName)) {
    return { ok: false, detail: 'Invalid branch name.' };
  }
  try {
    await gitAsync(workingDirectory, ['push', '-u', 'origin', branchName], 30_000);
    return { ok: true, detail: `Pushed branch "${branchName}" to origin.` };
  } catch (err) {
    return {
      ok: false,
      detail: redactSecrets(err instanceof Error ? err.message : 'Git push failed.'),
    };
  }
}
