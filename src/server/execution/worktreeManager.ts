import { execFile, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import type { BrainCheckpoint, CheckpointFileSnapshot, KeplerSqliteAdapter } from '../sqliteStore';
import { resolveSafeFileInsideRoot } from './workspaceFs';

const execFileAsync = promisify(execFile);

export interface GitWorktreeEntry {
  path: string;
  head: string;
  branch: string;
  isMain: boolean;
  isKeplerManaged: boolean;
}

const ALLOWED_CLONE_HOSTS = new Set(['github.com', 'gitlab.com', 'bitbucket.org']);

/**
 * Sanitizes a branch/worktree slug to prevent git option injection and traversal.
 */
export function sanitizeBranchSlug(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('-') || trimmed.includes('..') || trimmed.includes('@{')) {
    return null;
  }
  const cleaned = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9._/-]+/g, '-')
    .replace(/\/+/g, '/')
    .replace(/^-+|-+$|^\/+|\/+$/g, '');
  if (cleaned.length < 2 || cleaned.length > 64) return null;
  if (cleaned.includes('..') || cleaned.startsWith('-') || cleaned.includes('@{')) return null;
  if (!/^[a-z0-9][a-z0-9._/-]{1,63}$/.test(cleaned)) return null;
  return cleaned;
}

/**
 * Validates an HTTPS repository URL for safe `git clone` without shell invocation.
 */
export function validateGitCloneUrl(
  rawUrl: string,
): { ok: true; cloneUrl: string; owner: string; repoName: string; fullName: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  // Allow shorthand owner/repo for GitHub
  const shorthand = /^([A-Za-z0-9_.-]{1,100})\/([A-Za-z0-9_.-]{1,100})$/.exec(trimmed);
  const candidate = shorthand ? `https://github.com/${shorthand[1]}/${shorthand[2]}.git` : trimmed;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Enter a valid HTTPS GitHub/GitLab URL or owner/repo shorthand.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only HTTPS repository URLs are permitted for cloning.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Do not embed credentials directly in the clone URL.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_CLONE_HOSTS.has(host)) {
    return { ok: false, error: 'Cloning is limited to github.com, gitlab.com, and bitbucket.org.' };
  }
  const segments = parsed.pathname
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.git$/i, '')
    .split('/')
    .filter(Boolean);
  if (segments.length !== 2) {
    return { ok: false, error: 'Repository URL must specify owner/repository.' };
  }
  const [owner, repoName] = segments;
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repoName)) {
    return { ok: false, error: 'Repository owner or name contains unsupported characters.' };
  }
  if (owner === '.' || owner === '..' || repoName === '.' || repoName === '..') {
    return { ok: false, error: 'Invalid repository path.' };
  }
  return {
    ok: true,
    cloneUrl: `https://${host}/${owner}/${repoName}.git`,
    owner,
    repoName,
    fullName: `${owner}/${repoName}`,
  };
}

export { resolveSafeFileInsideRoot };

export function listGitWorktrees(repoRoot: string): GitWorktreeEntry[] {
  const root = resolve(repoRoot);
  const managedPrefix = resolve(root, '.kepler-worktrees') + sep;
  try {
    const raw = execFileSync('git', ['worktree', 'list', '--porcelain'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 3000,
    });
    const blocks = raw.trim().split(/\n\s*\n/).filter(Boolean);
    return blocks.map((block, idx) => {
      const lines = block.split('\n');
      let wtPath = '';
      let head = '';
      let branch = 'detached';
      for (const line of lines) {
        if (line.startsWith('worktree ')) wtPath = resolve(line.slice(9).trim());
        else if (line.startsWith('HEAD ')) head = line.slice(5).trim().slice(0, 10);
        else if (line.startsWith('branch ')) branch = line.slice(7).trim().replace(/^refs\/heads\//, '');
      }
      return {
        path: wtPath,
        head,
        branch,
        isMain: idx === 0 || wtPath === root,
        isKeplerManaged: wtPath.startsWith(managedPrefix),
      };
    });
  } catch {
    return [];
  }
}

export function createIsolatedWorktree(
  repoRoot: string,
  rawBranchSlug: string,
): { ok: true; worktree: GitWorktreeEntry } | { ok: false; error: string } {
  const slug = sanitizeBranchSlug(rawBranchSlug);
  if (!slug) {
    return { ok: false, error: 'Invalid branch slug (use 2-64 letters, numbers, dashes, or slashes).' };
  }
  const root = resolve(repoRoot);
  const container = resolve(root, '.kepler-worktrees');
  const dirName = slug.replace(/\//g, '--');
  const targetDir = resolve(container, dirName);
  if (!targetDir.startsWith(container + sep)) {
    return { ok: false, error: 'Worktree path escaped isolation root.' };
  }
  if (existsSync(targetDir)) {
    return { ok: false, error: `Worktree already exists at .kepler-worktrees/${dirName}` };
  }

  mkdirSync(container, { recursive: true });
  const branchName = slug.startsWith('kepler/') ? slug : `kepler/${slug}`;
  try {
    // Try creating new branch worktree; if branch already exists, attach it cleanly
    try {
      execFileSync('git', ['worktree', 'add', '-b', branchName, targetDir], {
        cwd: root,
        encoding: 'utf8',
        timeout: 8000,
      });
    } catch {
      execFileSync('git', ['worktree', 'add', targetDir, branchName], {
        cwd: root,
        encoding: 'utf8',
        timeout: 8000,
      });
    }
    const list = listGitWorktrees(root);
    const created = list.find((w) => resolve(w.path) === targetDir) ?? {
      path: targetDir,
      head: 'HEAD',
      branch: branchName,
      isMain: false,
      isKeplerManaged: true,
    };
    return { ok: true, worktree: created };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 240) : 'Failed to create isolated git worktree.',
    };
  }
}

export function removeIsolatedWorktree(
  repoRoot: string,
  worktreePath: string,
): { ok: true } | { ok: false; error: string } {
  const root = resolve(repoRoot);
  const container = resolve(root, '.kepler-worktrees');
  const target = resolve(worktreePath);
  if (!target.startsWith(container + sep)) {
    return { ok: false, error: 'Only Kepler-managed worktrees under .kepler-worktrees/ can be removed.' };
  }
  try {
    execFileSync('git', ['worktree', 'remove', '--force', target], {
      cwd: root,
      encoding: 'utf8',
      timeout: 8000,
    });
    if (existsSync(target)) {
      rmSync(target, { recursive: true, force: true });
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 240) : 'Failed to remove worktree.' };
  }
}

export function getIsolatedWorktreeDiff(
  repoRoot: string,
  worktreePath: string,
): { ok: true; branch: string; mainBranch: string; status: string; diff: string; commitCount: number } | { ok: false; error: string } {
  const root = resolve(repoRoot);
  const container = resolve(root, '.kepler-worktrees');
  const target = resolve(worktreePath);
  if (!target.startsWith(container + sep) || !existsSync(target)) {
    return { ok: false, error: 'Worktree must reside inside .kepler-worktrees/ and exist on disk.' };
  }
  try {
    const mainBranch =
      execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8', timeout: 3000 }).trim() || 'main';
    const branch =
      execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: target, encoding: 'utf8', timeout: 3000 }).trim() || 'HEAD';
    const status = execFileSync('git', ['status', '--short'], { cwd: target, encoding: 'utf8', timeout: 3000 }).trim();
    const uncommittedDiff = execFileSync('git', ['diff', 'HEAD'], { cwd: target, encoding: 'utf8', timeout: 4000 });
    let branchDiff = '';
    let commitCount = 0;
    try {
      const countRaw = execFileSync('git', ['rev-list', '--count', `${mainBranch}..${branch}`], {
        cwd: root,
        encoding: 'utf8',
        timeout: 3000,
      }).trim();
      commitCount = Number.parseInt(countRaw, 10) || 0;
      if (commitCount > 0) {
        branchDiff = execFileSync('git', ['diff', `${mainBranch}...${branch}`], {
          cwd: root,
          encoding: 'utf8',
          timeout: 4000,
        });
      }
    } catch {
      // Branch may be unborn or detached; fall back to working tree diff
    }
    const combinedDiff = [branchDiff.trim(), uncommittedDiff.trim()].filter(Boolean).join('\n\n').slice(0, 80_000);
    return {
      ok: true,
      branch,
      mainBranch,
      status,
      diff: combinedDiff,
      commitCount,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 240) : 'Failed to inspect worktree diff.' };
  }
}

export function mergeIsolatedWorktree(
  repoRoot: string,
  worktreePath: string,
  commitMessage?: string,
): { ok: true; mergedBranch: string; mainBranch: string; output: string } | { ok: false; error: string } {
  const root = resolve(repoRoot);
  const container = resolve(root, '.kepler-worktrees');
  const target = resolve(worktreePath);
  if (!target.startsWith(container + sep) || !existsSync(target)) {
    return { ok: false, error: 'Only Kepler-managed worktrees under .kepler-worktrees/ can be merged.' };
  }
  try {
    const mainStatus = execFileSync('git', ['status', '--short'], { cwd: root, encoding: 'utf8', timeout: 3000 }).trim();
    if (mainStatus) {
      return { ok: false, error: 'Main checkout has uncommitted changes. Commit or stash before merging worktree.' };
    }
    const wtStatus = execFileSync('git', ['status', '--short'], { cwd: target, encoding: 'utf8', timeout: 3000 }).trim();
    if (wtStatus) {
      execFileSync('git', ['add', '-A'], { cwd: target, encoding: 'utf8', timeout: 5000 });
      execFileSync(
        'git',
        ['commit', '-m', (commitMessage || 'chore(kepler): checkpoint isolated worktree changes').slice(0, 120)],
        { cwd: target, encoding: 'utf8', timeout: 5000 },
      );
    }
    const mainBranch =
      execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8', timeout: 3000 }).trim() || 'main';
    const branch =
      execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: target, encoding: 'utf8', timeout: 3000 }).trim();
    if (!branch || branch === 'HEAD' || branch === mainBranch) {
      return { ok: false, error: 'Worktree must be on a named feature branch distinct from main checkout.' };
    }
    const output = execFileSync('git', ['merge', '--no-ff', branch, '-m', `Merge isolated worktree branch ${branch}`], {
      cwd: root,
      encoding: 'utf8',
      timeout: 8000,
    }).trim();
    return {
      ok: true,
      mergedBranch: branch,
      mainBranch,
      output: output || `Merged ${branch} into ${mainBranch}`,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 240) : 'Worktree merge failed.' };
  }
}

export async function cloneRepositoryIntoWorkspace(
  baseClonesDir: string,
  rawUrl: string,
): Promise<{ ok: true; localPath: string; fullName: string; owner: string; repoName: string; defaultBranch: string } | { ok: false; error: string }> {
  const checked = validateGitCloneUrl(rawUrl);
  if (!checked.ok) return checked;

  const base = resolve(baseClonesDir);
  mkdirSync(base, { recursive: true });
  const folder = `${checked.owner}--${checked.repoName}`.replace(/[^a-zA-Z0-9._-]/g, '-');
  const targetDir = resolve(base, folder);
  if (!targetDir.startsWith(base + sep)) {
    return { ok: false, error: 'Clone destination escaped confined workspace root.' };
  }

  try {
    if (!existsSync(targetDir)) {
      await execFileAsync('git', ['clone', '--depth', '1', '--', checked.cloneUrl, targetDir], {
        timeout: 45_000,
        maxBuffer: 2 * 1024 * 1024,
      });
    }
    let defaultBranch = 'main';
    try {
      defaultBranch =
        execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
          cwd: targetDir,
          encoding: 'utf8',
          timeout: 3000,
        }).trim() || 'main';
    } catch {
      // Fallback to main
    }
    return {
      ok: true,
      localPath: targetDir,
      fullName: checked.fullName,
      owner: checked.owner,
      repoName: checked.repoName,
      defaultBranch,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message.slice(0, 240) : 'Git clone failed.',
    };
  }
}

/**
 * Applies a diff hunk safely inside `repoRoot` while saving an atomic
 * pre-edit Time-Travel Checkpoint in SQLite so the user can rewind in 1 click.
 */
export function applyDiffWithCheckpoint(params: {
  sqlite: KeplerSqliteAdapter;
  repoRoot: string;
  filePath: string;
  before: string;
  after: string;
  sessionId?: string;
  turnId?: string;
  projectId?: string;
}): { ok: true; filePath: string; checkpointId: string } | { ok: false; status: number; error: string } {
  const safeTarget = resolveSafeFileInsideRoot(params.repoRoot, params.filePath);
  if (!safeTarget) {
    return { ok: false, status: 400, error: 'Target path is restricted or escaped attached repository boundary.' };
  }

  const existed = existsSync(safeTarget) && statSync(safeTarget).isFile();
  const previousContent = existed ? readFileSync(safeTarget, 'utf8') : '';

  if (params.before && !existed) {
    return { ok: false, status: 404, error: `File "${params.filePath}" not found inside attached repository.` };
  }
  if (params.before && !previousContent.includes(params.before)) {
    return { ok: false, status: 409, error: 'Target hunk no longer matches file content on disk.' };
  }

  const nextContent = params.before
    ? previousContent.replace(params.before, params.after)
    : existed
      ? `${previousContent}${previousContent.endsWith('\n') ? '' : '\n'}${params.after}`
      : params.after;

  if (Buffer.byteLength(nextContent, 'utf8') > 512 * 1024) {
    return { ok: false, status: 413, error: 'Patched file exceeds maximum safe edit size (512 KB).' };
  }

  const checkpointId = `cp-${randomUUID().slice(0, 10)}`;
  const snapshot: CheckpointFileSnapshot = {
    filePath: params.filePath,
    existed,
    content: previousContent,
  };
  const checkpoint: BrainCheckpoint = {
    id: checkpointId,
    sessionId: params.sessionId || 'workspace',
    turnId: params.turnId,
    projectId: params.projectId,
    label: `Before edit: ${params.filePath}`,
    files: [snapshot],
    createdAt: new Date().toISOString(),
  };
  params.sqlite.saveCheckpoint(checkpoint);

  mkdirSync(dirname(safeTarget), { recursive: true });
  writeFileSync(safeTarget, nextContent, 'utf8');

  return { ok: true, filePath: params.filePath, checkpointId };
}

/**
 * Restores all files captured in a Time-Travel Checkpoint back onto disk and
 * optionally truncates subsequent conversation turns cleanly.
 */
export function restoreCheckpointToDisk(params: {
  sqlite: KeplerSqliteAdapter;
  repoRoot: string;
  checkpointId: string;
  truncateThread?: boolean;
}): { ok: true; restoredFiles: string[]; truncatedTurns: number; checkpoint: BrainCheckpoint } | { ok: false; status: number; error: string } {
  const cp = params.sqlite.getCheckpoint(params.checkpointId);
  if (!cp) {
    return { ok: false, status: 404, error: 'Checkpoint not found.' };
  }

  const restoredFiles: string[] = [];
  for (const snap of cp.files) {
    const safeTarget = resolveSafeFileInsideRoot(params.repoRoot, snap.filePath);
    if (!safeTarget) {
      return { ok: false, status: 400, error: `Refused to restore restricted path: ${snap.filePath}` };
    }
    if (snap.existed) {
      mkdirSync(dirname(safeTarget), { recursive: true });
      writeFileSync(safeTarget, snap.content, 'utf8');
    } else if (existsSync(safeTarget)) {
      unlinkSync(safeTarget);
    }
    restoredFiles.push(snap.filePath);
  }

  let truncatedTurns = 0;
  if (params.truncateThread && cp.turnId) {
    truncatedTurns = params.sqlite.deleteBrainTurnsAfter(cp.sessionId, cp.turnId);
  }

  return { ok: true, restoredFiles, truncatedTurns, checkpoint: cp };
}

export function getDefaultClonesRoot(): string {
  return join(resolve(process.cwd()), 'data', 'workspaces');
}
