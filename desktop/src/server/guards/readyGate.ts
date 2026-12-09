import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { checkNewRoutes, greenTestFilesFromLog, judgeReady } from './readyProof';

function git(cwd: string, args: string[]): string {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000, maxBuffer: 8 * 1024 * 1024 });
}

/** Files a branch changed and added against its base commit. Undefined when git cannot say. */
export function branchFiles(workingDirectory: string, baseCommitSha: string): { touched: string[]; added: string[] } | undefined {
  if (!/^[0-9a-f]{7,64}$/i.test(baseCommitSha)) return undefined;
  try {
    const lines = (text: string) => text.split('\n').filter(Boolean);
    return {
      touched: lines(git(workingDirectory, ['diff', '--name-only', `${baseCommitSha}..HEAD`])),
      added: lines(git(workingDirectory, ['diff', '--name-only', '--diff-filter=A', `${baseCommitSha}..HEAD`])),
    };
  } catch {
    return undefined;
  }
}

/** Test files tracked by the checkout. */
export function trackedTestFiles(workingDirectory: string): string[] {
  try {
    return git(workingDirectory, ['ls-files', '*.test.ts', '*.test.tsx', '*.test.mjs', '*.spec.ts']).split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

export interface Readiness {
  ok: boolean;
  /** One sentence for the plan step when the branch is not ready. */
  reason?: string;
}

/**
 * Is the branch of a finished pane ready? It owes the tests of the files it touches, seen green in the terminal of the
 * pane or in a proof log, and a new route owes its tool and its roles row. A branch whose files cannot be read is
 * not ready: "unknown" is not "ready".
 */
export function assessReadiness(input: { workingDirectory: string; baseCommitSha: string; terminalText: string; proofLogPath?: string }): Readiness {
  const files = branchFiles(input.workingDirectory, input.baseCommitSha);
  if (!files) return { ok: false, reason: 'the files the branch changed cannot be read' };
  const logs = [input.terminalText];
  if (input.proofLogPath && existsSync(input.proofLogPath)) logs.push(readFileSync(input.proofLogPath, 'utf8'));
  const verdict = judgeReady({
    touchedFiles: files.touched,
    existingTestFiles: trackedTestFiles(input.workingDirectory),
    greenTestFiles: greenTestFilesFromLog(logs.join('\n')),
  });
  if (!verdict.ok) return { ok: false, reason: verdict.reason };
  const routes = checkNewRoutes({ addedFiles: files.added, touchedFiles: files.touched });
  if (!routes.ok) return { ok: false, reason: `not ready: a new route comes without ${routes.missing.join(' and ')}` };
  return { ok: true };
}
