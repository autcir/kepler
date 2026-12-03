import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MAC_ONLY, MAC_ONLY_DOCS } from './ossPaths.mjs';
import { denylistAt, droppedExclusions } from './ossSyncGate.mjs';
import { slow } from './testTimeout';

const NAME = 'Zed Quokka';
const TMP = realpathSync(tmpdir());
const env = (extra: Record<string, string> = {}) => ({ ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'Mara Quinn', GIT_AUTHOR_EMAIL: 'mara@example.com', GIT_COMMITTER_NAME: 'Mara Quinn', GIT_COMMITTER_EMAIL: 'mara@example.com', ...extra });
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: env(), encoding: 'utf8' }).trim();
const write = (root: string, path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const dirs: string[] = [];
const temp = (name: string) => {
  const dir = mkdtempSync(join(TMP, `yoji-sync-gate-${name}-`));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const denylist = (patterns: string[]) => JSON.stringify({ rules: patterns.map((pattern, i) => ({ id: i ? `rule-${i}` : 'personal-name', pattern, note: 'a person' })), paths: [] });

describe('the last sync\'s gate', () => {
  it('names the EXCLUDED entries a later list dropped, and reads the denylist as it was', () => {
    const top = temp('repo');
    write(top, 'yoji/scripts/ossPaths.mjs', "export const EXCLUDED = [\n  'mobile/',\n  'private/',\n  'site/',\n];\n");
    write(top, 'yoji/private/leakcheck/denylist.json', denylist([NAME]));
    git(top, 'init', '-q', '--template=', '-b', 'main');
    git(top, 'add', '-A');
    git(top, 'commit', '-q', '-m', 'gate');
    const sha = git(top, 'rev-parse', 'HEAD');
    const yoji = join(top, 'yoji');
    expect(droppedExclusions(yoji, sha, ['mobile/', 'private/', 'site/', 'video/'])).toEqual([]);
    expect(droppedExclusions(yoji, sha, ['mobile/'])).toEqual(['private/', 'site/']);
    const path = denylistAt(yoji, sha, temp('out'));
    expect(readFileSync(path, 'utf8')).toBe(denylist([NAME]));
  });

  it('throws when the commit has no EXCLUDED list or no denylist', () => {
    const top = temp('repo');
    write(top, 'yoji/scripts/ossPaths.mjs', 'export const OTHER = [];\n');
    git(top, 'init', '-q', '--template=', '-b', 'main');
    git(top, 'add', '-A');
    git(top, 'commit', '-q', '-m', 'no gate');
    const sha = git(top, 'rev-parse', 'HEAD');
    expect(() => droppedExclusions(join(top, 'yoji'), sha)).toThrow(/has no EXCLUDED list/);
    expect(() => denylistAt(join(top, 'yoji'), sha, temp('out'))).toThrow();
  });
});

describe('oss:sync with the last sync\'s gate', () => {
  /** A private monorepo first-imported into a bare public repo, with the real sync scripts and a stub gitleaks. */
  let fixture = '';
  beforeAll(() => {
    fixture = mkdtempSync(join(TMP, 'yoji-sync-gate-fixture-'));
    const top = join(fixture, 'mono');
    const yoji = join(top, 'yoji');
    mkdirSync(join(yoji, 'scripts'), { recursive: true });
    for (const f of ['ossSync.mjs', 'ossSyncGate.mjs', 'ossSyncPull.mjs', 'ossSyncTitles.mjs', 'ossWorkflows.mjs', 'releaseVersion.mjs', 'releaseAuto.mjs', 'ossExport.mjs', 'ossFirstImport.mjs', 'ossPaths.mjs', 'leakcheck.mjs', 'binaryText.mjs', 'leakText.mjs']) {
      copyFileSync(join(import.meta.dirname, f), join(yoji, 'scripts', f));
    }
    write(yoji, 'private/leakcheck/denylist.json', denylist([NAME]));
    write(yoji, 'package.json', '{\n  "name": "yoji",\n  "version": "0.1.0"\n}\n');
    write(yoji, 'src/app.ts', 'export const app = 1;\n');
    for (const f of ['.github/workflows/ci.yml', '.github/CODEOWNERS', '.github/dependabot.yml']) write(yoji, f, '# guard\n');
    for (const f of MAC_ONLY_DOCS) write(yoji, f, `${MAC_ONLY}\n`);
    write(yoji, 'site/index.html', '<p>site</p>\n');
    git(top, 'init', '-q', '--template=', '-b', 'main');
    git(top, 'add', '-A');
    git(top, 'commit', '-q', '-m', 'yoji');
    git(top, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    write(fixture, 'bin/gitleaks', '#!/bin/sh\n[ "$1" = version ] && exit 0\nwhile [ $# -gt 0 ]; do [ "$1" = --report-path ] && echo "[]" > "$2"; shift; done\n');
    chmodSync(join(fixture, 'bin', 'gitleaks'), 0o755);
    const target = join(fixture, 'target', 'yoji.git');
    git(top, 'init', '-q', '--bare', '--template=', '-b', 'main', target);
    const imported = spawnSync(process.execPath, [join(yoji, 'scripts', 'ossFirstImport.mjs'), 'HEAD', '--push', target, '--out', join(fixture, 'import')], { cwd: yoji, encoding: 'utf8', env: env({ PATH: `${join(fixture, 'bin')}${delimiter}${process.env.PATH}`, GH_TOKEN: '', YOJI_SYNC_TOKEN: '' }) });
    if (imported.status !== 0) throw new Error(imported.stderr);
  }, slow(60_000));
  afterAll(() => rmSync(fixture, { recursive: true, force: true }));

  /** A copy of the fixture with one more private commit, and the dry-run sync of it. */
  function syncAfter(title: string, change: (yoji: string) => void) {
    const dir = temp('mono');
    cpSync(fixture, dir, { recursive: true });
    const top = join(dir, 'mono');
    const yoji = join(top, 'yoji');
    change(yoji);
    git(top, 'add', '-A');
    git(top, 'commit', '-q', '-m', title);
    return spawnSync(process.execPath, [join(yoji, 'scripts', 'ossSync.mjs'), 'HEAD', '--dry-run'], { cwd: yoji, encoding: 'utf8', env: env({ PATH: `${join(dir, 'bin')}${delimiter}${process.env.PATH}`, YOJI_PUBLIC_REMOTE: join(dir, 'target', 'yoji.git'), YOJI_SYNC_TOKEN: '' }) });
  }

  it('syncs a change both gates pass', () => {
    const res = syncAfter('yoji: a second file', (yoji) => write(yoji, 'src/b.ts', 'export const b = 2;\n'));
    expect(res.stderr).toBe('');
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('- yoji: a second file');
  }, slow(60_000));

  it('refuses a commit that drops a denylist rule and adds what it caught', () => {
    const res = syncAfter('yoji: credits', (yoji) => {
      write(yoji, 'private/leakcheck/denylist.json', denylist([]));
      write(yoji, 'src/credits.ts', `export const by = '${NAME}';\n`);
    });
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/src\/credits.ts:1\s+personal-name/);
    expect(res.stderr).toMatch(/the leak gate with the denylist of the last sync's commit [0-9a-f]{12} failed, so nothing was pushed/);
  }, slow(60_000));

  it('refuses a commit that drops an EXCLUDED entry the last sync had', () => {
    const res = syncAfter('yoji: publish the site', (yoji) => {
      const paths = join(yoji, 'scripts', 'ossPaths.mjs');
      writeFileSync(paths, readFileSync(paths, 'utf8').replace("  'site/',\n", '').replace('export const PUBLISHED = [\n', "export const PUBLISHED = [\n  'site/**',\n"));
    });
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/EXCLUDED no longer leaves out site\/, which the last sync's commit [0-9a-f]{12} left out, so nothing was pushed/);
  }, slow(60_000));

  it('leaves out a title only the last sync\'s denylist flags', () => {
    const res = syncAfter(`yoji: notes for ${NAME}`, (yoji) => {
      write(yoji, 'private/leakcheck/denylist.json', denylist([]));
      write(yoji, 'src/c.ts', 'export const c = 3;\n');
    });
    expect(res.stderr).toBe('');
    expect(res.status).toBe(0);
    expect(res.stdout).not.toContain(NAME);
    expect(res.stdout).toContain('1 more change with a title the leak gate flags.');
  }, slow(60_000));
});
