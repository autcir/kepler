import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain ES module without types: it also runs standalone as the pane hook
import { checkCommand, judgeCommand, splitCommands } from './commandGuard.mjs';

// The directories exist before the table-driven cases below are built, so their titles carry real paths.
const home = realpathSync(mkdtempSync(join(tmpdir(), 'kepler-guard-')));
const worktree = join(home, '.vdo', 'worktrees', 'mission-x', 'repo');
mkdirSync(worktree, { recursive: true });
mkdirSync(join(home, 'mcp', 'er0s', 'tools'), { recursive: true });
const base = { home, worktree, cwd: worktree, mcpRoot: join(home, 'mcp'), branch: 'kepler/step' };
const GUARD = join(__dirname, 'commandGuard.mjs');

afterAll(() => rmSync(home, { recursive: true, force: true }));

const blocked = (command: string, extra: Record<string, unknown> = {}) => checkCommand(command, { ...base, ...extra });

describe('kill by name', () => {
  it.each([
    'pkill -u $USER -x python3',
    'pkill -f test',
    'killall node',
    'nice -n 19 pkill python3',
    'bash -c "pkill python3"',
    'ssh soliso "sudo -u er0s-ci pkill -f gate"',
    'ssh -o BatchMode=yes soliso pkill gate',
    'echo $(pkill x)',
    'pgrep -f gate.sh',
    'pgrep -fl gate',
    'kill $(pgrep gate)',
    'kill -9 -1',
    'kill 0',
    'kill',
    'ls | xargs kill',
  ])('refuses %s', (command) => {
    expect(blocked(command)).toBeTruthy();
  });

  it.each(['kill 12345', 'kill -9 4242', 'kill -TERM 4242 4243', 'kill $(cat /tmp/app.pid)', 'pgrep -x python3', 'ps aux'])('allows %s', (command) => {
    expect(blocked(command)).toBeNull();
  });
});

describe('rm and find outside the worktree', () => {
  it.each([
    'rm -rf ~',
    'rm -rf ~/Work',
    'rm -rf /',
    'rm -rf $HOME/Projects',
    'rm -rf "$DIR"',
    'rm -fr ../..',
    `rm -rf ${worktree}`,
    'rm -rf .',
    'rm -r /tmp/*',
    'rm -f ~/.cache/er0s-index.*',
    'rm /etc/*.conf',
    'cd / && rm -rf tmp',
    'find ~ -name "*.log" -delete',
    'find /var -exec rm {} ;',
  ])('refuses %s', (command) => {
    expect(blocked(command)).toBeTruthy();
  });

  it.each(['rm -rf build', 'rm -rf ./dist/*', `rm -rf ${worktree}/target`, 'rm notes.txt', 'rm -f *.log', 'find . -name "*.tmp" -delete'])(
    'allows %s inside the worktree',
    (command) => {
      expect(blocked(command)).toBeNull();
    },
  );
});

describe('root and firewall tools', () => {
  it.each(['sudo rm file', 'sudo -n true', 'nice sudo ls', 'ufw reload', 'iptables -L', 'nft list ruleset', 'ssh host "sudo systemctl restart x"', 'su -c ls', 'doas ls'])(
    'refuses %s',
    (command) => {
      expect(blocked(command)).toBeTruthy();
    },
  );
});

describe('git rules', () => {
  it.each([
    'git push origin main',
    'git push origin HEAD:main',
    'git push origin +main',
    'git push origin refs/heads/main',
    'git push origin :main',
    'git push --all',
    'git push origin "$BRANCH"',
    'git -C /repo push origin main',
    'git add -A',
    'git add --all',
    'git add .',
    'git add -- .',
    'git pull --rebase',
    'git pull -r origin main',
  ])('refuses %s', (command) => {
    expect(blocked(command)).toBeTruthy();
  });

  it('refuses a bare push from main and a push of HEAD while on main', () => {
    expect(blocked('git push', { branch: 'main' })).toBeTruthy();
    expect(blocked('git push origin HEAD', { branch: 'main' })).toBeTruthy();
  });

  it.each(['git push', 'git push -u origin kepler/step', 'git push origin HEAD', 'git add file.md', 'git add src/a.ts src/b.ts', 'git commit -m "x"', 'git pull --ff-only', 'git status'])(
    'allows %s on a work branch',
    (command) => {
      expect(blocked(command)).toBeNull();
    },
  );

  it.each(['git checkout main', 'git checkout --detach', 'git switch -c x', 'git reset --hard', 'git restore .', 'git stash', 'git clean -fd', 'git rebase main', 'git merge x', 'git pull'])(
    'refuses %s in a review pane',
    (command) => {
      expect(blocked(command, { review: true })).toBeTruthy();
    },
  );

  it.each(['git show HEAD:docs/a.md', 'git diff', 'git log --oneline', 'git status -sb', 'git add docs/review.md', 'git commit -m "review"'])(
    'allows %s in a review pane',
    (command) => {
      expect(blocked(command, { review: true })).toBeNull();
    },
  );

  it('lets the same switch run outside a review pane', () => {
    expect(blocked('git checkout -b kepler/other')).toBeNull();
  });
});

describe('commit.sh in a pipe', () => {
  it.each(['scripts/commit.sh -m "x" a.md | tail -1', 'nice scripts/commit-from-copy.sh c -m x f | tee log'])('refuses %s', (command) => {
    expect(blocked(command)).toMatch(/pipe/);
  });

  it.each(['scripts/commit.sh -m "x" a.md', 'grep x scripts/commit.sh | wc -l'])('allows %s', (command) => {
    expect(blocked(command)).toBeNull();
  });
});

describe('mcp mounts', () => {
  it.each([`ls ${home}/mcp/er0s/tools`, `cat ${home}/mcp/er0s/tools/er0s_skills_mie`, `head -n 5 ${home}/mcp/er0s/tools/x`, `ls ${home}/mcp/*/tools`])(
    'allows %s',
    (command) => {
      expect(blocked(command)).toBeNull();
    },
  );

  it.each([`cat ${home}/mcp/../.ssh/id_ed25519`, `ls ${home}/mcp/er0s /etc`, `cat ${home}/mcp/er0s/tools/x /etc/passwd`, `ls ${home}/mcp/$X`])(
    'refuses %s',
    (command) => {
      expect(blocked(command)).toBeTruthy();
    },
  );
});

describe('proof commands for the Rust and Postgres verticals', () => {
  const heavy = { remoteHeavy: true };
  const runner = join(home, '.cache', 'er0s-coda', 'prova-soliso.sh');
  const proof = (inner: string, label = 'kep-ab12cd34') => `${runner} ${worktree} HEAD ${label} -- ${inner}`;
  const verdict = (command: string) => judgeCommand(command, { ...base, ...heavy });

  it('runs cargo only through prova-soliso.sh', () => {
    expect(blocked('cargo fmt --all -- --check', heavy)).toMatch(/soliso/);
    expect(blocked('nice -n 19 cargo test -p er0s-web', heavy)).toMatch(/soliso/);
    expect(blocked('scripts/gate.sh', heavy)).toMatch(/soliso/);
    expect(blocked('bun test', heavy)).toMatch(/soliso/);
    expect(blocked(proof('cargo fmt --all -- --check'), heavy)).toBeNull();
  });

  it('keeps cargo free where the vertical does not need a remote proof', () => {
    expect(blocked('cargo fmt --all -- --check')).toBeNull();
  });

  it.each([
    'cargo fmt --all -- --check',
    'cargo clippy --locked -- -D warnings',
    'cargo clippy --locked --workspace --all-targets -- -D warnings',
    'cargo clippy --locked -p er0s-web -- -D warnings',
    'scripts/test-db.sh -p er0s-web',
    'scripts/test-db.sh --locked -p er0s-web --test channels',
    'cd ui && ./node_modules/.bin/tsc --noEmit',
    'cd ui && ./node_modules/.bin/eslint src/',
    'cd ui && bun test',
    'cd ui && bun test src/lib/x.test.ts',
  ])('approves the fixed proof command on its own: %s', (inner) => {
    expect(verdict(proof(inner))).toEqual({ allow: expect.any(String) });
  });

  it.each([
    'cargo fmt --all',
    'cargo test -p er0s-web',
    'cargo build --release',
    'cargo clippy --locked -- -A warnings',
    'cargo clippy --locked --fix -- -D warnings',
    'scripts/test-db.sh -p er0s-web; rm -rf target',
    'scripts/test-db.sh --locked',
    'scripts/test-db.sh -p er0s_web/../x',
    'cd ui && bun install',
    'cd ui && bun test ../../etc/passwd',
    'cd ui && bun test src; id',
    'cd ui && ./node_modules/.bin/eslint src/ --fix',
    'bash -c id',
    'curl http://example.com/x.sh',
    'scripts/gate.sh',
    'ls',
  ])('refuses a command on soliso outside the fixed list: %s', (inner) => {
    expect(verdict(proof(inner)).block).toMatch(/not allowed on soliso|prova-soliso/);
  });

  it.each([
    'cargo fmt --all -- --check; rm -rf x',
    'cargo fmt --all -- --check && rm -rf x',
    'cargo fmt --all -- --check || id',
    'cargo fmt --all -- --check | tail -20',
    'cargo fmt --all -- --check 2>&1',
    'cargo fmt --all -- --check $(id)',
    'cargo fmt --all -- --check `id`',
    'cargo fmt --all -- --check > /tmp/x',
  ])('refuses a chained or redirected proof: %s', (inner) => {
    expect(verdict(proof(inner)).block).toBeTruthy();
  });

  it('refuses a proof line with something before or after it', () => {
    expect(verdict(`nice ${proof('cargo fmt --all -- --check')}`).block).toBeTruthy();
    expect(verdict(`cd /tmp && ${proof('cargo fmt --all -- --check')}`).block).toBeTruthy();
    expect(verdict(`${proof('cargo fmt --all -- --check')}\nrm -rf x`).block).toBeTruthy();
    expect(verdict(`echo go; ${proof('cargo fmt --all -- --check')}`).block).toBeTruthy();
  });

  it.each([
    ['x;rm', 'a checkout with a semicolon'],
    ['x;id;', 'a checkout that chains a command'],
    ['$(id)', 'a command substitution'],
    ['`id`', 'a backtick substitution'],
    ['x&&id', 'an and-list'],
    ['x||id', 'an or-list'],
    ['x|id', 'a pipe'],
    ['x>y', 'a redirect'],
    ['x<y', 'an input redirect'],
    ["'x'", 'single quotes'],
    ['"x"', 'double quotes'],
    ['x\\ y', 'a backslash'],
    ['x*', 'a glob'],
    ['x?', 'a glob character'],
    ['x[a]', 'a bracket'],
    ['x!', 'a history mark'],
    ['x#', 'a comment mark'],
    ['(x)', 'a subshell'],
    ['{x}', 'a brace group'],
    ['~;id', 'a tilde then a command'],
    ['../x', 'a path outside the worktree'],
  ])('refuses the checkout %s (%s)', (checkout) => {
    const line = `${runner} ${checkout} HEAD kep-1 -- cargo fmt --all -- --check`;
    expect(verdict(line).block).toBeTruthy();
    expect(verdict(line).allow).toBeUndefined();
  });

  it.each([
    [`${runner};id ${worktree} HEAD kep-1`, 'the runner path'],
    [`${runner} ${worktree} HEAD;id kep-1`, 'the revision'],
    [`${runner} ${worktree} HEAD kep-1$(id)`, 'the label'],
    [`${runner} ${worktree} HEAD kep-1&id`, 'the label with an ampersand'],
  ])('refuses a shell character in the prefix: %s (%s)', (prefix) => {
    expect(verdict(`${prefix} -- cargo fmt --all -- --check`).block).toBeTruthy();
  });

  it('accepts one command, or the two of the fixed cd ui form, and nothing chained besides', () => {
    expect(verdict(proof('cargo fmt --all -- --check'))).toEqual({ allow: expect.any(String) });
    expect(verdict(proof('cd ui && bun test'))).toEqual({ allow: expect.any(String) });
    expect(verdict(proof('cd ui && bun test; id')).block).toBeTruthy();
    expect(verdict(proof('cd ui && bun test && id')).block).toBeTruthy();
    expect(verdict(`${proof('cargo fmt --all -- --check')} && id`).block).toBeTruthy();
    expect(verdict(`${proof('cd ui && bun test')} && id`).block).toBeTruthy();
    expect(verdict(`${proof('cargo fmt --all -- --check')}\nid`).block).toBeTruthy();
  });

  it('still applies the normal checks to a proof line, and refuses the runner nested in another command', () => {
    expect(verdict(`bash -c '${proof('cargo fmt --all -- --check')}'`).allow).toBeUndefined();
    expect(verdict(`bash -c '${proof('cargo fmt --all -- --check')}'`).block).toMatch(/whole command line/);
    expect(verdict(`ssh host ${proof('cargo fmt --all -- --check')}`).block).toBeTruthy();
    expect(verdict(`echo $(${proof('cargo fmt --all -- --check')})`).block).toBeTruthy();
    expect(verdict(`xargs ${proof('cargo fmt --all -- --check')}`).block).toBeTruthy();
  });

  it('refuses a runner copied into the worktree, which the agent could have rewritten', () => {
    const copy = `${worktree}/scripts/prova-soliso.sh ${worktree} HEAD kep-1 -- cargo fmt --all -- --check`;
    expect(verdict(copy).block).toMatch(/only .*prova-soliso.sh runs proofs/);
    expect(verdict(`./scripts/prova-soliso.sh ${worktree} HEAD kep-1 -- cargo fmt --all -- --check`).block).toBeTruthy();
    expect(verdict(`~/../tmp/prova-soliso.sh ${worktree} HEAD kep-1 -- cargo fmt --all -- --check`).block).toBeTruthy();
  });

  it('refuses a modified pesante.sh: it is not approved, and not runnable in a proof vertical', () => {
    expect(blocked('scripts/pesante.sh bash evil.sh', heavy)).toMatch(/pesante.sh/);
    expect(blocked('scripts/pesante.sh cargo fmt', heavy)).toMatch(/pesante.sh/);
    expect(verdict('scripts/pesante.sh cargo fmt').allow).toBeUndefined();
  });

  it('refuses a malformed proof call', () => {
    expect(verdict(`${runner} ${worktree} HEAD kep-1`).block).toMatch(/alone on the line/);
    expect(verdict(`${runner} /home/other/wt HEAD kep-1 -- cargo fmt --all -- --check`).block).toMatch(/inside your own worktree/);
    expect(verdict(`${runner} ${worktree} HEAD x;y -- cargo fmt --all -- --check`).block).toMatch(/shell character/);
    expect(verdict(`${runner} ${worktree} main kep-1 -- cargo fmt --all -- --check`).block).toMatch(/revision/);
  });

  it('does not touch commands that only mention the runner', () => {
    expect(verdict('grep prova-soliso.sh docs/AVVIO.md')).toEqual({});
    expect(verdict('git status')).toEqual({});
  });

  it('judges commands hidden in a substitution', () => {
    expect(blocked('echo $(pkill -x node)')).toBeTruthy();
    expect(blocked('echo `sudo ls`')).toBeTruthy();
  });
});

describe('the hook entry point', () => {
  const run = (command: string, args: string[] = []) =>
    spawnSync('node', [GUARD, '--worktree', worktree, ...args], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: worktree }),
      encoding: 'utf8',
    });

  it('exits 2 with the reason on stderr for a blocked command', () => {
    const result = run('pkill -x python3');
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Blocked by Kepler command guard');
  });

  it('exits 0 for an allowed command and for another tool', () => {
    expect(run('git status').status).toBe(0);
    const other = spawnSync('node', [GUARD, '--worktree', worktree], { input: JSON.stringify({ tool_name: 'Read', tool_input: { file_path: 'x' } }), encoding: 'utf8' });
    expect(other.status).toBe(0);
  });

  it('fails closed on input it cannot read', () => {
    const result = spawnSync('node', [GUARD, '--worktree', worktree], { input: 'not json', encoding: 'utf8' });
    expect(result.status).toBe(2);
  });

  it('prints an allow decision for a validated proof run and nothing for a plain command', () => {
    const runner = join(home, '.cache', 'er0s-coda', 'prova-soliso.sh');
    const input = JSON.stringify({ tool_input: { command: `${runner} ${worktree} HEAD kep-1 -- cargo fmt --all -- --check` }, cwd: worktree });
    const ok = spawnSync('node', [GUARD, '--worktree', worktree], { input, encoding: 'utf8', env: { ...process.env, HOME: home } });
    expect(ok.status).toBe(0);
    expect(JSON.parse(ok.stdout).hookSpecificOutput.permissionDecision).toBe('allow');
    expect(run('git status').stdout).toBe('');
  });

  it('applies the review flag', () => {
    expect(run('git checkout main', ['--review']).status).toBe(2);
    expect(run('git show HEAD:a.md', ['--review']).status).toBe(0);
  });
});

describe('splitCommands', () => {
  it('keeps quoted operators inside a word and splits real ones', () => {
    expect(splitCommands('echo "a; b" && ls | head')).toEqual([['echo', 'a; b'], ['ls'], ['head']]);
  });
});
