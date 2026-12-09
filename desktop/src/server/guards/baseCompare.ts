/**
 * G-BASE (6/12): the Kepler proofs on soliso failed for the environment, 182 red even on the base, and the reds could
 * have been taken for the branch's own. Every proof is compared with the same proof on the base commit. A red that is
 * also on the base is "environment" and is never charged to the branch; a red only on the branch is the branch's;
 * a red on the base that is green on the branch is fixed by it.
 */

export interface ProofRun {
  /** Names of the failed tests (file plus test title, or file alone), from the log of the run. */
  failed: string[];
  /** Total tests the run reported; 0 means the run did not really work and proves nothing. */
  total: number;
}

export interface BaseComparison {
  /** Red on the branch and green on the base: the branch broke these. */
  introduced: string[];
  /** Red on both: the environment or an old failure, not the branch's. */
  environment: string[];
  /** Red on the base and green on the branch. */
  fixed: string[];
  /** One sentence: what the owner must read. */
  summary: string;
  /** True when the same proof really ran on the base (a log with a test total). */
  baseRan: boolean;
  /** The branch may be called green only when it introduced nothing and both runs really ran. */
  branchOk: boolean;
}

/** Failed test names from a vitest or bun log: lines like ` FAIL  src/a.test.ts > title` or ` × src/a.test.ts`. */
export function failedTestsFromLog(log: string): string[] {
  const failed = new Set<string>();
  for (const line of log.split('\n')) {
    const match = /^\s*(?:FAIL|✗|×|❯)\s+(\S+\.(?:test|spec)\.\w+)(?:\s*(?:>|›)\s*(.+?))?\s*(?:\(\d+ tests?.*\))?\s*(?:\d+ms)?\s*$/.exec(line);
    if (match) failed.add(match[2] ? `${match[1]} > ${match[2].trim()}` : match[1]);
  }
  return [...failed].sort();
}

/** Total tests the log reports ("Tests  31 passed (31)" or "12 pass"), or 0 when no summary is found. */
export function totalTestsFromLog(log: string): number {
  const vitest = /^\s*Tests\s+(?:.*?(\d+)\s+failed)?.*?(?:\|)?\s*(?:(\d+)\s+passed)?.*\((\d+)\)/m.exec(log);
  if (vitest) return Number(vitest[3]);
  const bun = /^\s*(\d+)\s+pass\s*$/m.exec(log);
  if (bun) {
    const fail = /^\s*(\d+)\s+fail\s*$/m.exec(log);
    return Number(bun[1]) + Number(fail?.[1] ?? 0);
  }
  return 0;
}

export function compareWithBase(branch: ProofRun, base: ProofRun | undefined): BaseComparison {
  if (!base || base.total === 0) {
    return {
      introduced: [],
      environment: [],
      fixed: [],
      branchOk: false,
      baseRan: false,
      summary: 'the same proof on the base commit is missing or did not run: the reds of the branch cannot be told from the environment',
    };
  }
  if (branch.total === 0) {
    return { introduced: [], environment: [], fixed: [], branchOk: false, baseRan: true, summary: 'the proof of the branch did not run (no test counted)' };
  }
  const onBase = new Set(base.failed);
  const onBranch = new Set(branch.failed);
  const introduced = branch.failed.filter((name) => !onBase.has(name));
  const environment = branch.failed.filter((name) => onBase.has(name));
  const fixed = base.failed.filter((name) => !onBranch.has(name));
  const parts = [`${introduced.length} red only on the branch`, `${environment.length} red on the base too (environment)`];
  if (fixed.length) parts.push(`${fixed.length} fixed by the branch`);
  return { introduced, environment, fixed, branchOk: introduced.length === 0, baseRan: true, summary: parts.join(', ') };
}
