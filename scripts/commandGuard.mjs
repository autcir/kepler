#!/usr/bin/env node
// C-KILL: PreToolUse(Bash) filter for the Claude panes Kepler launches.
// Kepler copies this file next to the pane's protected settings (outside the worktree) and registers it as a hook.
// It guards against the mistakes agents made (killing processes by name, deleting outside the worktree, switching
// branches in a review pane), not against someone trying to bypass it.
// Usage as a hook: node commandGuard.mjs --worktree <dir> [--review] [--remote-heavy] [--mcp-root <dir>]
// Reads the hook JSON on stdin; exit 2 plus a reason on stderr blocks the command.
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const OPERATORS = new Set([';', '&&', '||', '|', '&', '(', ')', '{', '}', '\n']);
const WRAPPERS = new Set(['nice', 'ionice', 'nohup', 'time', 'env', 'command', 'exec', 'timeout', 'stdbuf', 'setsid']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash']);
const ROOT_TOOLS = new Set(['sudo', 'doas', 'su', 'pkexec', 'ufw', 'iptables', 'ip6tables', 'nft', 'nftables']);
const KILL_BY_NAME = new Set(['pkill', 'killall', 'killall5']);
const HEAVY_TOOLS = new Set(['cargo', 'rustc', 'rustfmt', 'clippy-driver', 'tsc', 'vitest', 'eslint', 'next']);
const HEAVY_SCRIPTS = new Set(['gate.sh', 'test-db.sh', 'prova-mirata.sh']);
const REVIEW_BLOCKED_GIT = new Set(['checkout', 'switch', 'reset', 'restore', 'stash', 'clean', 'rebase', 'merge', 'pull', 'cherry-pick', 'revert']);
const GIT_VALUE_OPTS = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path']);
const PUSH_VALUE_OPTS = new Set(['-o', '--push-option', '--repo', '--receive-pack', '--exec']);
const READ_TOOLS = new Set(['ls', 'cat', 'head']);
const PROOF_LABEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,47}$/;
const MAX_DEPTH = 6;

/** Splits a command line into simple commands (arrays of words), honoring quotes and shell operators. */
export function splitCommands(text) {
  const commands = [];
  let words = [];
  let word = '';
  let started = false;
  let quote = '';
  const endWord = () => {
    if (started) words.push(word);
    word = '';
    started = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length) commands.push(words);
    words = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote === "'") {
      if (ch === "'") quote = '';
      else word += ch;
    } else if (quote === '"') {
      if (ch === '"') quote = '';
      else if (ch === '\\' && i + 1 < text.length) word += text[++i];
      else word += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      started = true;
    } else if (ch === '\\' && i + 1 < text.length) {
      word += text[++i];
      started = true;
    } else if (ch === '$' && text[i + 1] === '(') {
      // Keep a command substitution inside its word; its content is checked separately.
      let depth = 0;
      let j = i;
      for (; j < text.length; j += 1) {
        if (text[j] === '(') depth += 1;
        if (text[j] === ')') {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      word += text.slice(i, j + 1);
      started = true;
      i = j;
    } else if (/\s/.test(ch) && ch !== '\n') {
      endWord();
    } else if (ch === '\n' || ch === ';' || ch === '&' || ch === '|' || ch === '(' || ch === ')' || ch === '{' || ch === '}') {
      if ((ch === '{' || ch === '}') && (started || word)) {
        word += ch;
        continue;
      }
      endCommand();
    } else {
      word += ch;
      started = true;
    }
  }
  endCommand();
  return commands;
}

/** Contents of every `$(...)` and backtick substitution in the text, so they are judged as commands too. */
export function substitutions(text) {
  const found = [];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '$' && text[i + 1] === '(') {
      let depth = 0;
      let j = i + 1;
      for (; j < text.length; j += 1) {
        if (text[j] === '(') depth += 1;
        if (text[j] === ')') {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      found.push(text.slice(i + 2, j));
    } else if (text[i] === '`') {
      const end = text.indexOf('`', i + 1);
      if (end > i) {
        found.push(text.slice(i + 1, end));
        i = end;
      }
    }
  }
  return found;
}

function stripPrefix(words) {
  let rest = words;
  while (rest.length) {
    const head = rest[0];
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(head)) {
      rest = rest.slice(1);
    } else if (WRAPPERS.has(basename(head))) {
      const wrapper = basename(head);
      rest = rest.slice(1);
      while (rest.length && (rest[0].startsWith('-') || /^[A-Za-z_][A-Za-z0-9_]*=/.test(rest[0]))) {
        const flag = rest[0];
        const takesValue = ['-n', '-c', '-s', '-k', '-u'].includes(flag) && rest.length > 1;
        rest = rest.slice(takesValue ? 2 : 1);
      }
      if (wrapper === 'timeout' && rest.length && /^\d+[smhd]?$/.test(rest[0])) rest = rest.slice(1);
    } else {
      break;
    }
  }
  return rest;
}

function realPath(path) {
  let current = resolve(path);
  const tail = [];
  while (!existsSync(current) && dirname(current) !== current) {
    tail.unshift(basename(current));
    current = dirname(current);
  }
  try {
    return join(realpathSync(current), ...tail);
  } catch {
    return resolve(path);
  }
}

function expand(arg, cwd, home) {
  let value = arg;
  if (value === '~' || value.startsWith('~/')) value = home + value.slice(1);
  value = value.replace(/^\$\{?HOME\}?(?=\/|$)/, home);
  if (/[$`]/.test(value)) return null;
  return realPath(resolve(cwd, value));
}

function inside(path, root) {
  return Boolean(root) && (path === root || path.startsWith(root + sep));
}

function hasGlob(value) {
  return /[*?[]/.test(value);
}

/** Directory a glob target lists: the longest prefix before the first glob character. */
function globBase(value) {
  const cut = value.search(/[*?[]/);
  const prefix = value.slice(0, cut);
  return prefix.endsWith('/') ? prefix : dirname(prefix) || '.';
}

/** Current branch of the checkout at `cwd`, or '' when it cannot be read (then a bare push is refused). */
function currentBranch(cwd) {
  try {
    return execFileSync('git', ['-C', cwd, 'symbolic-ref', '--short', '-q', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
  } catch {
    return '';
  }
}

function pushToMain(args, branch) {
  if (args.some((a) => a === '--all' || a === '--mirror' || a === '--branches')) return true;
  const positional = [];
  for (let i = 0; i < args.length; i += 1) {
    if (PUSH_VALUE_OPTS.has(args[i])) i += 1;
    else if (!args[i].startsWith('-')) positional.push(args[i]);
  }
  const refspecs = positional.slice(1);
  if (!refspecs.length) return branch === 'main' || branch === '';
  for (const raw of refspecs) {
    const spec = raw.replace(/^\+/, '');
    if (/[*?[$`]/.test(spec)) return true;
    let dst = spec.includes(':') ? spec.split(':', 2)[1] : spec;
    if (dst === 'HEAD' || dst === '@') dst = branch;
    if (dst.replace(/^refs\//, '').replace(/^heads\//, '') === 'main') return true;
    if (dst === '' && branch === 'main') return true;
  }
  return false;
}

function splitGit(args) {
  let rest = [...args];
  let dir = '';
  while (rest.length && rest[0].startsWith('-')) {
    if (GIT_VALUE_OPTS.has(rest[0]) && rest.length > 1) {
      if (rest[0] === '-C') dir = rest[1];
      rest = rest.slice(2);
    } else {
      rest = rest.slice(1);
    }
  }
  return { sub: rest[0] ?? '', opts: rest.slice(1), dir };
}

function checkGit(args, ctx) {
  const { sub, opts } = splitGit(args);
  if (ctx.review && REVIEW_BLOCKED_GIT.has(sub)) {
    return `git ${sub} in a review pane: a reviewer reads with "git show <rev>:<file>" and never moves the branch (lesson 1/12).`;
  }
  if (sub === 'pull' && opts.some((o) => o === '--rebase' || o === '-r' || o.startsWith('--rebase='))) {
    return 'git pull --rebase rewrites the local branch; fetch and merge fast-forward only (lesson 30/11).';
  }
  if (sub === 'add' && opts.some((o) => ['-A', '--all', '.', ':/', '*'].includes(o))) {
    return 'git add -A / . commits files of other agents; add each file by name (git add <file>).';
  }
  if (sub === 'push' && pushToMain(opts, ctx.branch ?? currentBranch(ctx.cwd))) {
    return 'git push towards main: only the integration queue moves main; push your own work branch and open a pull request.';
  }
  return null;
}

function checkRm(args, ctx) {
  const flags = args.filter((a) => a.startsWith('-') && !a.startsWith('--')).join('');
  const recursive = /[rR]/.test(flags) || args.includes('--recursive');
  const targets = args.filter((a) => !a.startsWith('-'));
  for (const target of targets) {
    if (hasGlob(target) && !recursive) {
      const base = expand(globBase(target), ctx.cwd, ctx.home);
      if (base === null || !inside(base, ctx.worktree)) return `rm with a glob outside the worktree (${target}): delete only a file you named.`;
    }
    if (!recursive) continue;
    const path = expand(hasGlob(target) ? globBase(target) : target, ctx.cwd, ctx.home);
    if (path === null) return `rm -r on a path with a variable or substitution (${target}) cannot be checked: write the path.`;
    if (!inside(path, ctx.worktree) || (path === ctx.worktree && !hasGlob(target))) {
      return `rm -r outside the worktree (${target}): it deleted the whole home on 30/11.`;
    }
  }
  return null;
}

function checkFind(args, ctx) {
  if (!args.includes('-delete') && !(args.includes('-exec') && args.some((a) => ['rm', '/usr/bin/rm'].includes(a)))) return null;
  const roots = [];
  for (const arg of args) {
    if (arg.startsWith('-') || arg === '!' || arg === '(') break;
    roots.push(arg);
  }
  for (const root of roots.length ? roots : ['.']) {
    const path = expand(root, ctx.cwd, ctx.home);
    if (path === null || !inside(path, ctx.worktree)) return `find that deletes outside the worktree (${root}).`;
  }
  return null;
}

function checkReadTool(cmd, args, ctx) {
  // `head -n 5 file`: the number after -n or -c is an option value, not a path.
  const targets = args.filter((a, i) => !a.startsWith('-') && !(i > 0 && ['-n', '-c'].includes(args[i - 1])));
  if (!ctx.mcpRoot || !targets.length) return null;
  const resolved = targets.map((t) => expand(hasGlob(t) ? globBase(t) : t, ctx.cwd, ctx.home));
  const touches = (arg) => /(^|\/)mcp(\/|$)/.test(arg);
  if (!targets.some(touches)) return null;
  if (resolved.some((p) => p === null || !inside(p, ctx.mcpRoot))) {
    return `${cmd} on the mcp mount must list only paths inside ${ctx.mcpRoot}.`;
  }
  return null;
}

function checkKill(args) {
  const hint = 'kill only with a PID read from ps or from the PID file of your own start: kill <pid> or kill $(cat file.pid).';
  let rest = [...args];
  if (rest[0] === '-s' && rest.length > 1) rest = rest.slice(2);
  else if (/^-(\d+|[A-Za-z]+)$/.test(rest[0] ?? '')) rest = rest.slice(1);
  if (!rest.length) return hint;
  const pidOk = (a) => (/^\d+$/.test(a) && Number(a) > 1) || /^\$\(cat\s+[^)|;&\s]+\)$/.test(a);
  return rest.every(pidOk) ? null : hint;
}

// The only commands prova-soliso.sh may run on soliso, matched against the whole inner string: no shell
// operator, substitution, pipe or redirect can sit in any of these forms (the single `&&` is part of the console form).
const PACKAGE = '[a-z][a-z0-9_-]{0,63}';
const PROOF_COMMANDS = [
  /^cargo fmt --all -- --check$/,
  new RegExp(`^cargo clippy --locked(?: --workspace| --all-targets| --all-features| (?:-p|--package) ${PACKAGE})* -- -D warnings$`),
  new RegExp(`^scripts/test-db\\.sh(?: --locked)? -p ${PACKAGE}(?: --test [a-z][a-z0-9_]{0,63})?(?: --no-fail-fast)?$`),
  /^cd ui && \.\/node_modules\/\.bin\/tsc --noEmit$/,
  /^cd ui && \.\/node_modules\/\.bin\/eslint src\/$/,
  /^cd ui && bun test(?: [A-Za-z0-9_][A-Za-z0-9_./-]*)?$/,
];
const PROOF_RUNNER_LINE = /^(\S+) (\S+) (\S+) (\S+) -- (.+)$/;
const PROOF_CHECKOUT = /^[A-Za-z0-9_./~-]+$/;
// No shell metacharacter anywhere before ` -- `: runner, checkout, revision and label are plain words.
const SHELL_META = /[;&|$`<>(){}\\'"*?[\]!#]/;
const PROOF_ALLOWED_TEXT =
  'allowed on soliso: "cargo fmt --all -- --check", "cargo clippy --locked [-p <crate>] -- -D warnings", ' +
  '"scripts/test-db.sh [--locked] -p <crate> [--test <name>]", "cd ui && ./node_modules/.bin/tsc --noEmit", ' +
  '"cd ui && ./node_modules/.bin/eslint src/", "cd ui && bun test [path]".';

/** True when a command of the line (after env and nice-style wrappers) is a script called prova-soliso.sh. */
function namesProofRunner(text) {
  return splitCommands(text).some((words) => basename(stripPrefix(words)[0] ?? '') === 'prova-soliso.sh');
}

/**
 * Judges a command line that names prova-soliso.sh. It must be exactly
 * `<home>/.cache/er0s-coda/prova-soliso.sh <worktree> <HEAD|sha> <label> -- <one allowed command>`, alone on the line.
 * Returns { block } or { allow }; the allow decision lets the hook approve it without a generic permission rule.
 */
function judgeProofRunner(text, ctx) {
  const line = PROOF_RUNNER_LINE.exec(text.trim());
  if (!line) return { block: `prova-soliso.sh <worktree> HEAD <label> -- <command>, alone on the line, with no pipe, redirect or chained command. ${PROOF_ALLOWED_TEXT}` };
  const [, runner, checkout, revision, label, inner] = line;
  if (SHELL_META.test(`${runner} ${checkout} ${revision} ${label}`)) {
    return { block: 'prova-soliso.sh: no shell character (; & | $ ` < > ( ) { } \\ quotes * ? [ ] ! #) before the -- of the command.' };
  }
  if (!PROOF_CHECKOUT.test(checkout)) return { block: 'prova-soliso.sh checkout: only letters, digits and _ . / ~ - are allowed in the path.' };
  const wanted = join(ctx.home, '.cache', 'er0s-coda', 'prova-soliso.sh');
  if (expand(runner, ctx.cwd, ctx.home) !== wanted) return { block: `only ${wanted} runs proofs: a script inside the worktree can be rewritten by the agent.` };
  const path = expand(checkout, ctx.cwd, ctx.home);
  if (path === null || !inside(path, ctx.worktree)) return { block: 'prova-soliso.sh runs only a checkout inside your own worktree.' };
  if (revision !== 'HEAD' && !/^[0-9a-f]{7,40}$/.test(revision)) return { block: 'prova-soliso.sh revision: HEAD or a commit hash.' };
  if (!PROOF_LABEL.test(label)) return { block: 'prova-soliso.sh label: letters, digits, dot, dash; at most 48 characters.' };
  if (!PROOF_COMMANDS.some((pattern) => pattern.test(inner.trim()))) {
    return { block: `command not allowed on soliso: ${inner.trim().slice(0, 80)}. ${PROOF_ALLOWED_TEXT}` };
  }
  // One command, or the two of the fixed `cd ui && <tool>` form; anything else chained on the line is refused.
  const parts = splitCommands(text).length;
  if (parts !== (inner.trim().startsWith('cd ui && ') ? 2 : 1)) return { block: 'prova-soliso.sh must be the only command on the line.' };
  return { allow: 'proof command on soliso within the fixed list' };
}

function checkHeavy(cmd, args, ctx) {
  if (!ctx.remoteHeavy) return null;
  const script = basename(cmd);
  const bun = script === 'bun' && ['test', 'build'].includes(args[0]);
  const npx = ['npx', 'pnpm', 'npm'].includes(script) && args.some((a) => HEAVY_TOOLS.has(a) || a === 'test');
  if (HEAVY_TOOLS.has(script) || HEAVY_SCRIPTS.has(script) || bun || npx) {
    return `${script} does not compile on the PC for this vertical: run it on soliso with ~/.cache/er0s-coda/prova-soliso.sh <worktree> HEAD <label> -- <command>.`;
  }
  return null;
}

function checkSimple(words, ctx, depth) {
  const tokens = stripPrefix(words);
  if (!tokens.length) return null;
  const cmd = basename(tokens[0]);
  const args = tokens.slice(1);
  if (ROOT_TOOLS.has(cmd)) return `${cmd} is not for agents: root, firewall and kernel changes belong to the owner (lessons 30/11, 29/11).`;
  if (KILL_BY_NAME.has(cmd)) return `${cmd} kills by name and takes other agents' processes (lessons 21/11, 4/12): read the PID from ps or the PID file and run kill <pid>.`;
  if (cmd === 'pgrep' && args.some((a) => a === '-f' || (/^-[a-zA-Z]+$/.test(a) && a.includes('f')) || a === '--full')) {
    return 'pgrep -f matches its own shell (lessons 22/11): use pgrep -x <name> or the PID file.';
  }
  if (cmd === 'kill') return checkKill(args);
  if (SHELLS.has(cmd)) {
    const flag = args.findIndex((a) => /^-[a-zA-Z]*c[a-zA-Z]*$/.test(a));
    if (flag >= 0) return checkText(args[flag + 1] ?? '', ctx, depth + 1);
    return null;
  }
  if (cmd === 'eval') return checkText(args.join(' '), ctx, depth + 1);
  if (cmd === 'ssh') {
    const words = args.filter((a) => !a.startsWith('-'));
    for (let i = 0; i < words.length; i += 1) {
      const reason = checkText(words[i], ctx, depth + 1) ?? checkText(words.slice(i).join(' '), ctx, depth + 1);
      if (reason) return reason;
    }
    return null;
  }
  if (cmd === 'xargs') {
    const rest = args.filter((a) => !a.startsWith('-'));
    return rest.length ? checkSimple(rest, ctx, depth + 1) : null;
  }
  if (cmd === 'rm') return checkRm(args, ctx);
  if (cmd === 'find') return checkFind(args, ctx);
  if (cmd === 'git') return checkGit(args, ctx);
  // At the top of the line the full judgement already ran; nested in bash -c, ssh, xargs, a substitution: refused.
  if (cmd === 'prova-soliso.sh') return depth === 0 ? null : 'prova-soliso.sh runs only as the whole command line, not nested in another command.';
  if (cmd === 'pesante.sh' && ctx.remoteHeavy) {
    return 'pesante.sh runs a script of the worktree, which the agent can rewrite, and this vertical proves on soliso: use prova-soliso.sh.';
  }
  if (READ_TOOLS.has(cmd)) return checkReadTool(cmd, args, ctx);
  return checkHeavy(cmd, args, ctx);
}

function checkText(text, ctx, depth = 0) {
  if (depth > MAX_DEPTH) return 'command nested too deeply to be checked.';
  for (const inner of substitutions(text)) {
    const reason = checkText(inner, ctx, depth + 1);
    if (reason) return reason;
  }
  let cwd = ctx.cwd;
  for (const words of splitCommands(text)) {
    if (words[0] === 'cd' && words.length > 1) {
      const next = expand(words[1], cwd, ctx.home);
      cwd = next ?? '/nonexistent-unresolved';
      continue;
    }
    const reason = checkSimple(words, { ...ctx, cwd }, depth);
    if (reason) return reason;
  }
  return null;
}

/** True when commit.sh / commit-from-copy.sh is the command whose output goes into a pipe. */
function commitScriptPiped(text) {
  for (const piece of text.split(/&&|\|\||;|\n/)) {
    if (!piece.includes('|')) continue;
    const head = stripPrefix(piece.split('|')[0].trim().split(/\s+/).filter(Boolean));
    if (head.length && /(^|\/)commit(-from-copy)?\.sh$/.test(head[0])) return true;
  }
  return false;
}

/**
 * Judges one Bash command: { block: reason } when it must not run, { allow } when it is one of the few commands the
 * guard approves by itself (a validated proof run), {} when the normal permission rules decide.
 * @param {string} command
 * @param {{ cwd?: string, worktree?: string, review?: boolean, remoteHeavy?: boolean, mcpRoot?: string, home?: string, branch?: string }} options
 */
function contextFor(options) {
  return {
    cwd: options.cwd ?? options.worktree ?? process.cwd(),
    worktree: options.worktree ? realPath(options.worktree) : '',
    review: Boolean(options.review),
    remoteHeavy: Boolean(options.remoteHeavy),
    mcpRoot: options.mcpRoot ? realPath(options.mcpRoot) : '',
    home: options.home ?? homedir(),
    branch: options.branch,
  };
}

export function judgeCommand(command, options = {}) {
  const ctx = contextFor(options);
  const runner = namesProofRunner(command) ? judgeProofRunner(command, ctx) : undefined;
  if (runner?.block) return { block: runner.block };
  if (commitScriptPiped(command)) {
    return { block: 'commit.sh in a pipe loses its exit code (28/11: four failed commits looked fine): run it alone and read the result.' };
  }
  // The normal checks run on every command, a proof line included: no early exit.
  // The inner proof command already passed the fixed list, so the heavy-tool rule (cargo on the PC) does not apply to it.
  const reason = checkText(command, runner ? { ...ctx, remoteHeavy: false } : ctx);
  if (reason) return { block: reason };
  return runner?.allow ? { allow: runner.allow } : {};
}

/** Reason to block one Bash command, or null when it may run (same options as judgeCommand). */
export function checkCommand(command, options = {}) {
  return judgeCommand(command, options).block ?? null;
}

function parseArgs(argv) {
  const out = { review: false, remoteHeavy: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--worktree') out.worktree = argv[++i];
    else if (argv[i] === '--mcp-root') out.mcpRoot = argv[++i];
    else if (argv[i] === '--review') out.review = true;
    else if (argv[i] === '--remote-heavy') out.remoteHeavy = true;
  }
  return out;
}

async function readStdin() {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  let input;
  try {
    input = JSON.parse(await readStdin());
  } catch {
    process.stderr.write('Blocked by Kepler command guard: the hook input is not readable.\n');
    return 2;
  }
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') return 0;
  const verdict = judgeCommand(command, { ...options, cwd: input.cwd });
  if (verdict.block) {
    process.stderr.write(`Blocked by Kepler command guard: ${verdict.block}\n`);
    return 2;
  }
  if (verdict.allow) {
    process.stdout.write(
      `${JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: verdict.allow } })}\n`,
    );
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => process.exit(code),
    () => {
      process.stderr.write('Blocked by Kepler command guard: internal error (fail closed).\n');
      process.exit(2);
    },
  );
}
