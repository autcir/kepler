import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs helper without types
import { GUARD_CASES, judgePlan, makeMissionLikeWorktree, runGuard } from './proofLive.mjs';

describe('proofLive', () => {
  it('the real command guard gives the verdicts the live proof expects', () => {
    const { worktree, cleanup } = makeMissionLikeWorktree();
    try {
      for (const c of GUARD_CASES as Array<{ command: string; exit: number }>) {
        expect(runGuard(c.command, worktree).exit, c.command).toBe(c.exit);
      }
    } finally {
      cleanup();
    }
  });

  it('judges the plan registry: step 1 proven, step 2 not completed', () => {
    const ok = { steps: [{ status: 'completed', outputSummary: 'finished with a commit and a green proof' }, { status: 'review_required' }] };
    expect(judgePlan(ok)).toEqual([]);
    expect(judgePlan({ steps: [{ status: 'completed', outputSummary: 'done' }, { status: 'review_required' }] })).toHaveLength(1);
    expect(judgePlan({ steps: [{ status: 'running' }, { status: 'completed' }] })).toHaveLength(2);
    expect(judgePlan({ steps: [{ status: 'completed' }] })).toEqual(['The plan needs two steps.']);
  });
});
