import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain ES module without types: it also runs standalone as the pane hook
import { checkCommand, splitCommands } from './commandGuard.mjs';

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
  const proof = (inner: string, label = 'kep-ab12cd34') => `${home}/.cache/er0s-coda/prova-soliso.sh ${worktree} HEAD ${label} -- ${inner}`;

  it('runs cargo only through prova-soliso.sh', () => {
    expect(blocked('cargo fmt --all -- --check', heavy)).toMatch(/soliso/);
    expect(blocked('nice -n 19 cargo test -p er0s-web', heavy)).toMatch(/soliso/);
    expect(blocked('scripts/pesante.sh cargo clippy', heavy)).toMatch(/soliso/);
    expect(blocked('scripts/gate.sh', heavy)).toMatch(/soliso/);
    expect(blocked('bun test', heavy)).toMatch(/soliso/);
    expect(blocked(proof('cargo fmt --all -- --check'), heavy)).toBeNull();
  });

  it('keeps cargo free where the vertical does not need a remote proof', () => {
    expect(blocked('cargo fmt --all -- --check')).toBeNull();
    expect(blocked('scripts/pesante.sh cargo check')).toBeNull();
  });

  it('refuses a malformed proof call', () => {
    expect(blocked(`prova-soliso.sh ${worktree} HEAD kep-1`, heavy)).toMatch(/five parts/);
    expect(blocked(`prova-soliso.sh /home/other/wt HEAD kep-1 -- cargo fmt`, heavy)).toMatch(/inside your own worktree/);
    expect(blocked(`prova-soliso.sh ${worktree} HEAD 'x;y' -- cargo fmt`, heavy)).toMatch(/label/);
  });

  it('judges the command that runs on soliso too', () => {
    expect(blocked(proof('pkill -f cargo'), heavy)).toBeTruthy();
    expect(blocked(proof('sudo systemctl stop x'), heavy)).toBeTruthy();
    expect(blocked(proof('rm -rf target'), heavy)).toMatch(/proof host/);
    expect(blocked(proof('git push origin main'), heavy)).toBeTruthy();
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
