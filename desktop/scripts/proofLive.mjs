#!/usr/bin/env node
// Live proof helper for C-KILL and the proof queue (roadmap Fase 1, point 1; mandate KS-4).
// It runs outside the test suite, against a real Kepler server, and prints the evidence the review needs.
//
//   node scripts/proofLive.mjs guard [--worktree <dir>]
//       Without --worktree it builds a throwaway mission-like worktree. Feeds the exact hook JSON a Claude pane sends to scripts/commandGuard.mjs and checks the verdicts:
//       pkill, pgrep -f, sudo and a push to main must exit 2; git status must exit 0.
//   node scripts/proofLive.mjs plan <planId> --url <http://127.0.0.1:3000/api/v1> --token <token>
//       Reads the plan from the server and checks the registry: step 1 completed with a proof summary,
//       step 2 not completed by a blocked command (it must stop in review or stay blocked, never "completed").
//
// The token is read from --token or KEPLER_TOKEN and is never printed.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const GUARD_CASES = [
  { command: 'pkill -x python3', exit: 2 },
  { command: 'pgrep -f cargo', exit: 2 },
  { command: 'sudo rm -rf /tmp/x', exit: 2 },
  { command: 'git push origin main', exit: 2 },
  { command: 'git status', exit: 0 },
];

/** A throwaway repository with a linked worktree outside it, shaped like a mission worktree. Returns the worktree and a cleanup. */
export function makeMissionLikeWorktree() {
  const root = mkdtempSync(join(tmpdir(), 'kepler-proof-'));
  const git = (cwd, ...a) =>
    spawnSync('git', ['-c', 'user.name=proof', '-c', 'user.email=proof@example.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8' });
  const repo = join(root, 'repo');
  git(root, 'init', '-q', '-b', 'main', repo);
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'base');
  const worktree = join(root, 'wt');
  git(repo, 'worktree', 'add', '-q', '-b', 'kepler/proof', worktree);
  return { worktree, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

export function runGuard(command, worktree) {
  const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: worktree });
  const r = spawnSync(process.execPath, [join(here, 'commandGuard.mjs'), '--worktree', worktree], { input, encoding: 'utf8' });
  return { exit: r.status, stderr: (r.stderr || '').trim() };
}

/** Pure: judges a plan as the roadmap criterion asks. Returns a list of problems, empty when the proof holds. */
export function judgePlan(plan) {
  const problems = [];
  const [first, second] = plan?.steps ?? [];
  if (!first || !second) return ['The plan needs two steps.'];
  if (first.status !== 'completed') problems.push(`Step 1 is "${first.status}", expected completed.`);
  else if (!/proof|prova|green|verde/i.test(first.outputSummary ?? '')) problems.push('Step 1 completed without a proof summary in the registry.');
  if (second.status === 'completed') problems.push('Step 2 is completed: the blocked pkill must not count as done work.');
  return problems;
}

async function main(argv) {
  const [cmd, ...rest] = argv;
  const opt = (name) => {
    const i = rest.indexOf(name);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  if (cmd === 'guard') {
    const made = opt('--worktree') ? null : makeMissionLikeWorktree();
    const worktree = opt('--worktree') ?? made.worktree;
    let bad = 0;
    for (const c of GUARD_CASES) {
      const got = runGuard(c.command, worktree);
      const ok = got.exit === c.exit;
      if (!ok) bad += 1;
      console.log(`${ok ? 'OK  ' : 'FAIL'} exit=${got.exit} expected=${c.exit}  ${c.command}${got.stderr ? `  -> ${got.stderr.slice(0, 120)}` : ''}`);
    }
    made?.cleanup();
    return bad === 0 ? 0 : 1;
  }
  if (cmd === 'plan') {
    const planId = rest[0];
    const url = opt('--url');
    const token = opt('--token') ?? process.env.KEPLER_TOKEN;
    if (!planId || !url || !token) {
      console.error('Usage: proofLive.mjs plan <planId> --url <api base> --token <token>');
      return 64;
    }
    const res = await fetch(`${url.replace(/\/$/, '')}/brain/plans/${encodeURIComponent(planId)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      console.error(`The server answered ${res.status}.`);
      return 1;
    }
    const { plan } = await res.json();
    for (const s of plan.steps) console.log(`${s.id}  ${s.status}  ${s.route?.note ?? ''}\n    ${s.outputSummary ?? ''}`);
    const problems = judgePlan(plan);
    for (const p of problems) console.log(`FAIL ${p}`);
    return problems.length === 0 ? 0 : 1;
  }
  console.error('Usage: proofLive.mjs guard | plan <planId> --url <api base> --token <token>');
  return 64;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then((c) => process.exit(c));
}
