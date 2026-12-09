import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { inspectMissionDiff } from './missionWorktree';

const directories: string[] = [];

afterEach(() => {
  for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function run(cwd: string, args: string[]): string {
  return execFileSync('git', ['-c', 'user.name=Kepler Test', '-c', 'user.email=kepler@example.invalid', '-C', cwd, ...args], {
    encoding: 'utf8',
  }).trim();
}

describe('server-side git in a mission worktree', () => {
  // Cold review 6/12: the agent can point the worktree's .git at a config it wrote. A plain `git status` from the
  // server then ran its core.fsmonitor program as the Kepler user; core.hooksPath=/dev/null did not cover it.
  it('never runs the fsmonitor program a worktree config names', () => {
    const root = mkdtempSync(join(tmpdir(), 'kepler-fsmonitor-'));
    directories.push(root);
    const repo = join(root, 'repo');
    run(root, ['init', '-q', 'repo']);
    writeFileSync(join(repo, 'a.txt'), 'a\n');
    run(repo, ['add', 'a.txt']);
    run(repo, ['commit', '-q', '-m', 'a']);
    const base = run(repo, ['rev-parse', 'HEAD']);

    const marker = join(root, 'ran');
    const hook = join(root, 'hook.sh');
    writeFileSync(hook, `#!/bin/sh\ntouch '${marker}'\nexit 1\n`);
    chmodSync(hook, 0o755);
    run(repo, ['config', 'core.fsmonitor', hook]);

    inspectMissionDiff(repo, base);
    expect(existsSync(marker)).toBe(false);
  });
});
