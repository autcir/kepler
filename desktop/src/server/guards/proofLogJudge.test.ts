import { describe, expect, it } from 'vitest';
import { judgeProofLog } from './proofLogJudge';

describe('G-PROVA-VERDE: a proof is green only with real work in the log', () => {
  it('rejects the 6/12 case: a clippy run that printed only its own end marker', () => {
    expect(judgeProofLog('CLIPPY-FINE 0\n').ok).toBe(false);
  });

  it('rejects an empty log and an empty grep', () => {
    expect(judgeProofLog('').ok).toBe(false);
    expect(judgeProofLog('revision abc\n').ok).toBe(false);
  });

  it('rejects a log where the tool was not found even with a summary-looking word elsewhere', () => {
    expect(judgeProofLog('bash: bunx: command not found\n').ok).toBe(false);
    expect(judgeProofLog('sh: 1: vitest: not found\n').ok).toBe(false);
    expect(judgeProofLog('Finished earlier\nbash: bunx: command not found\n').ok).toBe(false);
  });

  it('rejects a failed test behind a zero exit code', () => {
    expect(judgeProofLog(' Test Files  1 failed | 2 passed (3)\n      Tests  2 failed | 9 passed (11)\n').ok).toBe(false);
    expect(judgeProofLog('test result: FAILED. 3 passed; 1 failed\n').ok).toBe(false);
  });

  it('accepts a cargo run that finished', () => {
    expect(judgeProofLog('   Checking er0s-core v0.1.0\n    Finished `dev` profile [unoptimized] target(s) in 41.2s\n').ok).toBe(true);
  });

  it('accepts vitest, bun test and cargo test summaries', () => {
    expect(judgeProofLog(' Test Files  4 passed (4)\n      Tests  31 passed (31)\n').ok).toBe(true);
    expect(judgeProofLog('bun test v1.1\n 12 pass\n 0 fail\n').ok).toBe(true);
    expect(judgeProofLog('test result: ok. 14 passed; 0 failed; 0 ignored\n').ok).toBe(true);
  });
});
