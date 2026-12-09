import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { type BaseComparison, compareWithBase, failedTestsFromLog, totalTestsFromLog } from '../guards/baseCompare';
import { judgeProofLog } from '../guards/proofLogJudge';

/** Where `prova-soliso.sh` appends one line when a proof starts and one when it ends. */
export const proofRegistryPath = (): string => join(homedir(), '.cache', 'er0s-coda', 'turno-soliso.md');
/** Where `prova-soliso.sh` keeps the log of each run: `<label>-<first 12 of the revision>/out.log`. */
export const proofLogRoot = (): string => join(homedir(), '.cache', 'prova-soliso');

export type RemoteProofState = 'green' | 'red' | 'missing';

export interface RemoteProofOutcome {
  state: RemoteProofState;
  /** One sentence for the plan step. */
  summary: string;
  logPath?: string;
}

export function proofLabelForSession(sessionId: string): string {
  return `kep-${sessionId.replace(/^hsess-/, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12)}`;
}

/**
 * Default command of the lightest proof. It is clippy, not `cargo fmt --check`: fmt prints nothing when it passes,
 * and a proof is green only when its log shows real work (G-PROVA-VERDE: a `Finished` or `N passed` line).
 */
export const DEFAULT_PROOF_COMMAND = 'cargo clippy --locked --workspace -- -D warnings';

/** Instructions appended to the prompt of a step whose vertical needs a remote proof. */
export function remoteProofInstructions(label: string, worktree: string): string {
  const runner = '~/.cache/er0s-coda/prova-soliso.sh';
  return [
    '',
    'Remote proof (Kepler checks it before the step counts as done):',
    '- This vertical does not compile on the PC. Never run cargo, rustc or the gate here.',
    `- Commit first, then run, alone on the line (no pipe, no redirect, no && or ;): ${runner} ${worktree} HEAD ${label} -- ${DEFAULT_PROOF_COMMAND}`,
    '- Only these commands run on soliso: "cargo fmt --all -- --check", "cargo clippy --locked [-p <crate>] -- -D warnings", "scripts/test-db.sh [--locked] -p <crate> [--test <name>]", and, inside single quotes so that the && travels to soliso, \'cd ui && ./node_modules/.bin/tsc --noEmit\', \'cd ui && ./node_modules/.bin/eslint src/\', \'cd ui && bun test [path]\'. Anything else is refused.',
    '- A proof is green only when its log shows real work (a Finished or N passed line, no command not found). fmt and tsc print nothing when they pass, so also run clippy or a test.',
    '- A red is charged to your branch only if the same command is not red on the base. Run it on the base commit too, with the label <label>-base and the base revision, before you blame or fix: a red that is also on the base is the environment.',
    '- If the proof is red, fix it, commit again and run it again on the new HEAD. The step is done only with a commit and a green proof on that exact commit.',
  ].join('\n');
}

interface RegistryEnd {
  sha8: string;
  exitCode: number;
  logPath?: string;
}

/** The finished runs of a label, oldest first, read from the registry lines `... prova <label> fine <sha8>, uscita <n>, log <path>`. */
export function readRegistryEnds(label: string, registryPath = proofRegistryPath()): RegistryEnd[] {
  if (!existsSync(registryPath)) return [];
  const ends: RegistryEnd[] = [];
  const pattern = new RegExp(`prova ${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} fine ([0-9a-f]{8}), uscita (\\d+)(?:, log (\\S+))?`);
  for (const line of readFileSync(registryPath, 'utf8').split('\n')) {
    const match = pattern.exec(line);
    if (match) ends.push({ sha8: match[1], exitCode: Number(match[2]), logPath: match[3] });
  }
  return ends;
}

/**
 * Outcome of the remote proof for the exact commit the pane finished on.
 * Green needs the last finished run of that label on that commit to exit 0, and its log to name the full revision:
 * the registry alone is a text file, the log is what the runner printed from the checkout it really proved.
 */
export function readRemoteProofOutcome(
  label: string,
  headSha: string,
  options: { registryPath?: string; logRoot?: string } = {},
): RemoteProofOutcome {
  const sha8 = headSha.slice(0, 8);
  const forHead = readRegistryEnds(label, options.registryPath).filter((end) => end.sha8 === sha8);
  const last = forHead.at(-1);
  if (!last) {
    return { state: 'missing', summary: `No proof on soliso for commit ${sha8} (label ${label}): run prova-soliso.sh on HEAD before the step can close.` };
  }
  const logPath = last.logPath ?? join(options.logRoot ?? proofLogRoot(), `${label}-${headSha.slice(0, 12)}`, 'out.log');
  if (last.exitCode !== 0) {
    return { state: 'red', logPath, summary: `Proof on soliso is red for commit ${sha8} (exit ${last.exitCode}). Log: ${logPath}` };
  }
  const log = existsSync(logPath) ? readFileSync(logPath, 'utf8') : '';
  if (!log.includes(`revision ${headSha}`)) {
    return { state: 'missing', logPath, summary: `The registry reports a green run for ${sha8} but its log does not name that revision: not trusted. Log: ${logPath}` };
  }
  // G-PROVA-VERDE: an exit code of 0 with a log that shows no work (empty grep, command not found) is not green.
  const verdict = judgeProofLog(log);
  if (!verdict.ok) {
    return { state: 'missing', logPath, summary: `Exit 0 for ${sha8} but ${verdict.reason}: not green. Log: ${logPath}` };
  }
  return { state: 'green', logPath, summary: `Proof on soliso is green for commit ${sha8} (exit 0, summary line found). Log: ${logPath}` };
}

/**
 * G-BASE: compares the failed tests of the branch's proof log with those of the same proof run on the base commit
 * (label `<label>-base`). Missing logs give a comparison that cannot call the branch green.
 */
export function compareProofWithBase(
  label: string,
  headSha: string,
  baseSha: string | undefined,
  options: { logRoot?: string } = {},
): BaseComparison {
  const root = options.logRoot ?? proofLogRoot();
  const read = (name: string, sha: string) => {
    const path = join(root, `${name}-${sha.slice(0, 12)}`, 'out.log');
    if (!existsSync(path)) return undefined;
    const log = readFileSync(path, 'utf8');
    return { failed: failedTestsFromLog(log), total: totalTestsFromLog(log) };
  };
  const branch = read(label, headSha) ?? { failed: [], total: 0 };
  const base = baseSha ? read(`${label}-base`, baseSha) : undefined;
  return compareWithBase(branch, base);
}

export type WorktreeStepStatus = 'completed' | 'failed' | 'review_required';

/**
 * Status of a plan step whose pane finished inside a mission worktree.
 * The commit decides; when the session owes a remote proof, a green proof on the exact commit decides too.
 */
export function resolveWorktreeStep(input: {
  committed: boolean;
  errorsInText: number;
  proofLabel?: string;
  headSha?: string;
  registryPath?: string;
  logRoot?: string;
  /** G-PRONTO-FILE: whether the tests of the touched files were seen green. Absent means not assessed. */
  readiness?: { ok: boolean; reason?: string };
  /** Base commit of the mission worktree: a red proof is compared with the same proof on it (G-BASE). */
  baseCommitSha?: string;
}): { status: WorktreeStepStatus; proof?: RemoteProofOutcome; notReady?: string; baseComparison?: BaseComparison } {
  if (!input.committed) return { status: input.errorsInText > 0 ? 'failed' : 'review_required' };
  const notReady = input.readiness && !input.readiness.ok ? (input.readiness.reason ?? 'not ready') : undefined;
  if (!input.proofLabel) return notReady ? { status: 'review_required', notReady } : { status: 'completed' };
  const proof: RemoteProofOutcome = input.headSha
    ? readRemoteProofOutcome(input.proofLabel, input.headSha, { registryPath: input.registryPath, logRoot: input.logRoot })
    : { state: 'missing', summary: 'The commit the pane finished on cannot be read, so its proof cannot be matched.' };
  if (proof.state === 'green') return notReady ? { status: 'review_required', proof, notReady } : { status: 'completed', proof };
  if (proof.state === 'red' && input.headSha) {
    const comparison = compareProofWithBase(input.proofLabel, input.headSha, input.baseCommitSha, { logRoot: input.logRoot });
    // The same proof ran on the base and the branch added no red: the red is the environment, so the branch is neither
    // failed nor green. Without a real run on the base nothing can be told apart and the red stays the branch's.
    if (comparison.baseRan && comparison.introduced.length === 0) return { status: 'review_required', proof, baseComparison: comparison };
    return { status: 'failed', proof, baseComparison: comparison };
  }
  return { status: proof.state === 'red' ? 'failed' : 'review_required', proof };
}
