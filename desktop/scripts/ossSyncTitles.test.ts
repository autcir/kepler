import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanTitle, flaggedTitles, syncedFrom, syncTitles } from './ossSyncTitles.mjs';

const NAME = 'Zed Quokka';
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const temp = (name: string) => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), `yoji-sync-titles-${name}-`));
  dirs.push(dir);
  return dir;
};
const write = (root: string, path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'Mara Quinn', GIT_AUTHOR_EMAIL: 'mara@example.com', GIT_COMMITTER_NAME: 'Mara Quinn', GIT_COMMITTER_EMAIL: 'mara@example.com' };
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();

/** The real leak gate in a yoji/ of its own, with a denylist naming one person and gitleaks on PATH only when asked. */
function gate(withGitleaks: boolean) {
  const yoji = temp('yoji');
  for (const f of ['leakcheck.mjs', 'binaryText.mjs', 'leakText.mjs', 'ossPaths.mjs']) {
    mkdirSync(join(yoji, 'scripts'), { recursive: true });
    copyFileSync(join(import.meta.dirname, f), join(yoji, 'scripts', f));
  }
  write(yoji, 'private/leakcheck/denylist.json', JSON.stringify({ rules: [{ id: 'personal-name', pattern: NAME, note: 'a person' }], paths: [] }));
  write(yoji, 'private/leakcheck/baseline.json', '{}\n');
  const bin = temp('bin');
  if (withGitleaks) {
    write(bin, 'gitleaks', '#!/bin/sh\n[ "$1" = version ] && exit 0\nwhile [ $# -gt 0 ]; do [ "$1" = --report-path ] && echo "[]" > "$2"; shift; done\n');
    chmodSync(join(bin, 'gitleaks'), 0o755);
  }
  return (dir: string) => spawnSync(process.execPath, [join(yoji, 'scripts', 'leakcheck.mjs'), '--dir', dir], { encoding: 'utf8', env: { ...env, PATH: withGitleaks ? `${bin}${delimiter}${process.env.PATH}` : bin } });
}

describe('syncedFrom', () => {
  it('reads the private commit from a sync, export or import commit on the public main', () => {
    expect(syncedFrom('Sync from 611d23e3c10b (#5)\n\nbody')).toBe('611d23e3c10b');
    expect(syncedFrom('Export yoji from ecf2341734ea (#10)\n\nCo-authored-by: yoji export <export@yoji.invalid>')).toBe('ecf2341734ea');
    expect(syncedFrom('Import yoji from 0959c1b63b28')).toBe('0959c1b63b28');
    expect(syncedFrom('Merge pull request #2 from firecrawl/sync/2a27cd4eda4b\n\nSync from 2a27cd4eda4b')).toBe('2a27cd4eda4b');
  });

  it('finds nothing in any other commit', () => {
    for (const m of ['ci: Windows tests take their timeout floor from vitest.config.ts', 'Bump the npm group from 1 to 2', 'Exported yoji from abcdef1', '']) expect(syncedFrom(m), m).toBeNull();
  });
});

describe('cleanTitle', () => {
  it('takes out tracker codes and pull request numbers, alone or listed, and the punctuation they leave', () => {
    expect(cleanTitle('yoji: a privacy page, plus HSTS on the site (ORB-9726, ORB-9741) (#541)')).toBe('yoji: a privacy page, plus HSTS on the site');
    expect(cleanTitle('ORB-12: yoji: fix the #366 crash')).toBe('yoji: fix the crash');
    expect(cleanTitle('yoji: the seek bar holds still (HSTS, SCO-4)')).toBe('yoji: the seek bar holds still (HSTS)');
    expect(cleanTitle('yoji: Inbox triage (Primary, Later, Archived), undo (#548)')).toBe('yoji: Inbox triage (Primary, Later, Archived), undo');
    expect(cleanTitle('yoji: lands LUM-7; #12 next')).toBe('yoji: lands; next');
    expect(cleanTitle('(#9)')).toBe('');
  });

  it('takes out a tracker code in any case, and one written without its dash', () => {
    expect(cleanTitle('yoji: film C frames (orb-47)')).toBe('yoji: film C frames');
    expect(cleanTitle('Orb-12: yoji: tabs, from th_film and lum7302')).toBe('yoji: tabs, from th_film and');
    expect(cleanTitle('yoji: ORB_123 lands')).toBe('yoji: lands');
    expect(cleanTitle('yoji: utf-8 names, Apache-2.0 notices, MP4 and H264 clips')).toBe('yoji: utf-8 names, Apache-2.0 notices, MP4 and H264 clips');
  });
});

describe('syncTitles', () => {
  it('lists only commits that change a published file, oldest first, cleaned', () => {
    const top = temp('repo');
    git(top, 'init', '-q', '-b', 'main');
    const commit = (path: string, title: string) => {
      write(top, path, title);
      git(top, 'add', '-A');
      git(top, 'commit', '-q', '-m', title);
    };
    commit('README.md', 'outside yoji');
    const from = git(top, 'rev-parse', 'HEAD');
    commit('yoji/src/app.ts', 'yoji: the app (#1)');
    commit('yoji/mobile/app.tsx', 'yoji: phone app only');
    commit('yoji/site/index.html', 'yoji.sh only');
    commit('yoji/private/notes.md', 'yoji: private only');
    commit('yoji/post/phone/a.tsx', 'yoji: phone post only');
    write(top, 'yoji/mobile/b.tsx', 'b');
    commit('yoji/convex/b.ts', 'yoji: both halves (ORB-3)');
    commit('docs/x.md', 'outside yoji again');
    const sha = git(top, 'rev-parse', 'HEAD');
    expect(syncTitles(top, from, sha)).toEqual(['yoji: the app', 'yoji: both halves']);
    expect(syncTitles(top, null, sha)).toEqual(['yoji: the app', 'yoji: both halves']);
  });
});

describe('flaggedTitles', () => {
  it('names the titles the leak gate flags', () => {
    const titles = ['yoji: fine', `yoji: for ${NAME}`, 'yoji: also fine', `${NAME} again`];
    expect(flaggedTitles(titles, gate(true))).toEqual(new Set([1, 3]));
    expect(flaggedTitles(['yoji: fine'], gate(true))).toEqual(new Set());
  });

  it('fails closed when the gate gives no clear answer', () => {
    expect(() => flaggedTitles(['yoji: fine'], gate(false))).toThrow(/couldn't check the commit titles \(exit 2\)/);
    expect(() => flaggedTitles(['yoji: fine'], () => ({ status: 1, stderr: 'leakcheck: something else broke' }))).toThrow(/couldn't check/);
    expect(() => flaggedTitles(['yoji: fine'], () => ({ status: null, signal: 'SIGKILL', stderr: '' }))).toThrow(/exit SIGKILL/);
  });
});
