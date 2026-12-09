import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync, chmodSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildGuardHookCommand, verifyProtectedGuardConfig, writeProtectedGuardConfig } from './protectedGuardConfig';

const base = mkdtempSync(join(tmpdir(), 'kepler-guard-cfg-'));
afterAll(() => rmSync(base, { recursive: true, force: true }));
const scope = { worktree: '/home/u/.vdo/worktrees/mission-a/repo', review: false, remoteHeavy: true };

describe('protected command guard', () => {
  it('writes read-only files outside the worktree and registers a PreToolUse hook on Bash', () => {
    const cfg = writeProtectedGuardConfig('hsess-1', scope, base, '/home/u/mcp');
    expect(statSync(cfg.scriptPath).mode & 0o777).toBe(0o400);
    expect(statSync(cfg.settingsPath).mode & 0o777).toBe(0o400);
    expect(statSync(join(base, 'hsess-1')).mode & 0o777).toBe(0o700);
    expect(verifyProtectedGuardConfig(cfg)).toBe(true);
    const settings = JSON.parse(readFileSync(cfg.settingsPath, 'utf8'));
    const hook = settings.hooks.PreToolUse[0];
    expect(hook.matcher).toBe('Bash');
    expect(hook.hooks[0].command).toContain(`--worktree '${scope.worktree}'`);
    expect(hook.hooks[0].command).toContain('--remote-heavy');
    expect(hook.hooks[0].command).not.toContain('--review');
  });

  it('detects a changed script or settings file', () => {
    const cfg = writeProtectedGuardConfig('hsess-2', scope, base);
    chmodSync(cfg.scriptPath, 0o600);
    writeFileSync(cfg.scriptPath, 'process.exit(0);\n');
    expect(verifyProtectedGuardConfig(cfg)).toBe(false);
  });

  it('rewrites a leftover file of the same session and rejects an unsafe id', () => {
    writeProtectedGuardConfig('hsess-3', scope, base);
    expect(verifyProtectedGuardConfig(writeProtectedGuardConfig('hsess-3', scope, base))).toBe(true);
    expect(() => writeProtectedGuardConfig('../x', scope, base)).toThrow();
  });

  it('quotes paths and passes the review flag', () => {
    const command = buildGuardHookCommand('/g/a b.mjs', { worktree: "/w/it's", review: true, remoteHeavy: false }, '/m');
    expect(command).toContain(`'/g/a b.mjs'`);
    expect(command).toContain(`'/w/it'\\''s'`);
    expect(command).toContain('--review');
  });

  it('the written hook really blocks pkill and lets git status through', () => {
    const cfg = writeProtectedGuardConfig('hsess-4', { ...scope, worktree: base }, base);
    const command = JSON.parse(readFileSync(cfg.settingsPath, 'utf8')).hooks.PreToolUse[0].hooks[0].command as string;
    const run = (bash: string) =>
      spawnSync('bash', ['-c', command], { input: JSON.stringify({ tool_input: { command: bash }, cwd: base }), encoding: 'utf8' });
    expect(run('pkill -x python3').status).toBe(2);
    expect(run('git status').status).toBe(0);
  });

  it('writes the owner lessons read-only, passes them to the hook and detects a change (KS-5)', () => {
    const cfg = writeProtectedGuardConfig('hsess-les', { ...scope, lessons: [{ words: ['git', 'pull'], reason: 'use fetch and merge' }] }, base);
    expect(cfg.lessonsPath).toBeTruthy();
    expect(statSync(cfg.lessonsPath!).mode & 0o777).toBe(0o400);
    const command = JSON.parse(readFileSync(cfg.settingsPath, 'utf8')).hooks.PreToolUse[0].hooks[0].command as string;
    expect(command).toContain(`--lessons '${cfg.lessonsPath}'`);
    expect(verifyProtectedGuardConfig(cfg)).toBe(true);
    chmodSync(cfg.lessonsPath!, 0o600);
    writeFileSync(cfg.lessonsPath!, '[]');
    expect(verifyProtectedGuardConfig(cfg)).toBe(false);
  });

  it('adds no lessons flag without lessons', () => {
    const cfg = writeProtectedGuardConfig('hsess-nol', scope, base);
    expect(cfg.lessonsPath).toBeUndefined();
    expect(readFileSync(cfg.settingsPath, 'utf8')).not.toContain('--lessons');
  });
});
