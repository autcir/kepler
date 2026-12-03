import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';

function git(cwd: string, args: string[]): string {
  return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-C', cwd, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 15000,
  }).trim();
}

export function createMissionWorktree(repositoryPath: string) {
  const repository = git(repositoryPath, ['rev-parse', '--show-toplevel']);
  const baseCommitSha = git(repository, ['rev-parse', '--verify', 'HEAD^{commit}']);
  const branch = git(repository, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const root = join(homedir(), '.vdo', 'worktrees');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const directory = mkdtempSync(join(root, 'mission-'));
  const workingDirectory = join(directory, 'repo');
  try {
    git(repository, ['worktree', 'add', '--detach', '--', workingDirectory, baseCommitSha]);
  } catch (error) {
    try { rmdirSync(directory); } catch { /* Preserve any partial checkout for recovery. */ }
    throw error;
  }
  return {
    workingDirectory,
    baseCommitSha,
    branch,
    removeIfClean() {
      try {
        git(repository, ['worktree', 'remove', '--', workingDirectory]);
        rmdirSync(directory);
      } catch {
        // A worktree with local changes remains available for review.
      }
    },
  };
}

export function removeCleanMissionWorktree(workingDirectory: string, baseCommitSha: string): void {
  const root = realpathSync(join(homedir(), '.vdo', 'worktrees'));
  const checkout = realpathSync(workingDirectory);
  const local = relative(root, checkout).split(sep);
  if (local.length !== 2 || !/^mission-[A-Za-z0-9]+$/.test(local[0]) || local[1] !== 'repo') {
    throw new Error('This directory is outside KEPLER mission worktrees.');
  }
  const status = inspectMissionDiff(checkout, baseCommitSha);
  if (status.currentCommitSha !== baseCommitSha || status.status) {
    throw new Error('The worktree has local files or commits. Keep it until they are reviewed.');
  }
  git(checkout, ['worktree', 'remove', '--', checkout]);
  try { rmdirSync(dirname(checkout)); } catch { /* Leave any unrelated files in the parent intact. */ }
}

export function inspectMissionDiff(workingDirectory: string, baseCommitSha: string) {
  const currentCommitSha = git(workingDirectory, ['rev-parse', 'HEAD']);
  const status = git(workingDirectory, ['status', '--porcelain=v1', '--untracked-files=normal']);
  const trackedDiff = git(workingDirectory, ['--no-pager', 'diff', '--no-ext-diff', '--no-textconv', '--stat', baseCommitSha, '--']);
  const diffCheck = spawnSync('git', ['-C', workingDirectory, 'diff', '--no-ext-diff', '--no-textconv', '--check', baseCommitSha, '--'], {
    encoding: 'utf8', timeout: 15000,
  });
  return { currentCommitSha, status, trackedDiff, diffCheckExitCode: diffCheck.status };

}
