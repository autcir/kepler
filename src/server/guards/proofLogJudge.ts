/**
 * G-PROVA-VERDE (errors of 6/12 15:15 and of the day): a proof is green only when its log shows real work.
 * An exit code of 0 is not enough: an empty grep and a `bunx` that was not found both exit 0 and were
 * reported as green. The log must hold the summary line the tool prints when it really ran, and no line
 * that says the tool was missing.
 */

/** Summary lines of the tools Kepler's proofs run: cargo, vitest, bun test, Jest-style runners. */
const SUMMARY_PATTERNS: readonly RegExp[] = [
  /^\s*Finished\b/m, // cargo: "Finished `dev` profile ..."
  /\btest result: ok\b/, // cargo test
  /^\s*Test Files\s+\d+\s+passed/m, // vitest
  /^\s*Tests\s+\d+\s+passed/m, // vitest, jest
  /^\s*\d+\s+passed\b/m, // "12 passed"
  /^\s*\d+\s+pass\s*$/m, // bun test
];

/** Lines that prove the tool never ran, whatever the exit code says. */
const MISSING_TOOL_PATTERNS: readonly RegExp[] = [
  /command not found/i,
  /: not found\s*$/m,
  /No such file or directory/i,
  /Cannot find module/i,
  /ENOENT/,
];

/** Lines that prove a test or a check failed even if the wrapper exited 0. */
const FAILURE_PATTERNS: readonly RegExp[] = [/^\s*Tests\s+.*\b[1-9]\d*\s+failed\b/m, /\bFAILED\b/, /^\s*[1-9]\d*\s+fail\s*$/m];

export interface ProofLogVerdict {
  ok: boolean;
  /** One sentence for the plan step when the log is not trusted. */
  reason?: string;
}

/** Judges the text of a proof log. A green exit code with a log that fails this check is not green. */
export function judgeProofLog(log: string): ProofLogVerdict {
  const missing = MISSING_TOOL_PATTERNS.find((p) => p.test(log));
  if (missing) return { ok: false, reason: 'the log says a tool or file was not found, so the proof did not run' };
  const failed = FAILURE_PATTERNS.find((p) => p.test(log));
  if (failed) return { ok: false, reason: 'the log shows a failed test even though the exit code was 0' };
  if (!SUMMARY_PATTERNS.some((p) => p.test(log))) {
    return { ok: false, reason: 'the log has no summary line (Finished, N passed, Test Files): nothing shows that real work was done' };
  }
  return { ok: true };
}
