import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanupMissionWorktree, createMissionWorktree } from './missionWorktree';
import { materializeMissionContext } from './missionContextMaterializer';
import { removeProtectedGuardConfig } from './protectedGuardConfig';
import { removeProtectedMcpConfig } from './protectedMcpConfig';

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-C', cwd, ...args], {
    encoding: 'utf8',
  }).trim();

describe('end-of-step cleanup', () => {
  let root: string;
  let home: string;
  let originalHome: string | undefined;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'kepler-cleanup-'));
    originalHome = process.env.HOME;
    home = join(root, 'home');
    process.env.HOME = home;
    mkdirSync(home, { recursive: true });
  });

  afterAll(() => {
    process.env.HOME = originalHome;
    rmSync(root, { recursive: true, force: true });
  });

  function createRepo(name: string): string {
    const dir = join(root, name);
    mkdirSync(dir, { recursive: true });
    git(dir, 'init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'a.txt'), 'a\n');
    git(dir, 'add', 'a.txt');
    git(dir, 'commit', '-q', '-m', 'base');
    return dir;
  }

  it('removes a clean finished worktree but keeps the commit on its branch', () => {
    const repo = createRepo('clean');
    const wt = createMissionWorktree(repo, 'clean-step');
    writeFileSync(join(wt.workingDirectory, 'b.txt'), 'b\n');
    git(wt.workingDirectory, 'add', 'b.txt');
    git(wt.workingDirectory, 'commit', '-q', '-m', 'work');
    const commit = git(wt.workingDirectory, 'rev-parse', 'HEAD');

    const result = cleanupMissionWorktree(wt.workingDirectory);

    expect(result.removed).toBe(true);
    expect(existsSync(wt.workingDirectory)).toBe(false);
    expect(readdirSync(join(home, '.vdo', 'worktrees'))).toEqual([]);
    expect(git(repo, 'branch', '--list', '--contains', commit)).toContain(String(wt.branchName));
  });

  it('keeps a worktree with uncommitted files for review', () => {
    const repo = createRepo('dirty');
    const wt = createMissionWorktree(repo, 'dirty-step');
    writeFileSync(join(wt.workingDirectory, 'scratch.txt'), 'not saved\n');

    const result = cleanupMissionWorktree(wt.workingDirectory);

    expect(result.removed).toBe(false);
    expect(existsSync(wt.workingDirectory)).toBe(true);
  });

  it('keeps the materialized .kepler context out of git status in a linked worktree', () => {
    const repo = createRepo('materialized');
    const wt = createMissionWorktree(repo, 'materialized-step');
    materializeMissionContext({
      worktreeDir: wt.workingDirectory,
      missionTitle: 'Docs',
      objective: 'Write the docs',
      skills: [],
      mcps: [],
      plugins: [],
      brainMemories: [],
    });

    expect(git(wt.workingDirectory, 'status', '--porcelain=v1')).toBe('');
    expect(cleanupMissionWorktree(wt.workingDirectory).removed).toBe(true);
  });

  it('refuses to touch a directory outside the mission worktree root', () => {
    const repo = createRepo('outside');

    const result = cleanupMissionWorktree(repo);

    expect(result.removed).toBe(false);
    expect(result.detail).toContain('Not a Kepler mission worktree');
    expect(existsSync(join(repo, 'a.txt'))).toBe(true);
  });

  it('deletes only the per-session config folders it owns', () => {
    const mcpBase = join(root, 'mcp');
    const guardBase = join(root, 'guard');
    mkdirSync(join(mcpBase, 'hsess-clean'), { recursive: true });
    writeFileSync(join(mcpBase, 'hsess-clean', 'mcp.json'), '{}');
    mkdirSync(join(guardBase, 'hsess-clean'), { recursive: true });

    expect(removeProtectedMcpConfig('hsess-clean', mcpBase)).toBe(true);
    expect(removeProtectedGuardConfig('hsess-clean', guardBase)).toBe(true);
    expect(existsSync(join(mcpBase, 'hsess-clean'))).toBe(false);
    expect(existsSync(join(guardBase, 'hsess-clean'))).toBe(false);
    expect(mkdirSync(join(mcpBase, 'hsess-other'), { recursive: true })).toBeDefined();
    expect(existsSync(join(mcpBase, 'hsess-other'))).toBe(true);
    expect(() => removeProtectedMcpConfig('../evil', mcpBase)).toThrow();
  });
});
