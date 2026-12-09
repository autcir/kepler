import { describe, expect, it } from 'vitest';
import type { OrchestrationPlan, OrchestrationStep } from '../../shared/commandCenter';
import { selectEligibleSteps } from './planDispatch';

function step(id: string, status: OrchestrationStep['status'], dependsOnStepIds: string[] = []): OrchestrationStep {
  return { id, order: 1, title: id, verticalId: 'v02-backend', dependsOnStepIds, status, evidence: [] };
}

function plan(steps: OrchestrationStep[]): OrchestrationPlan {
  return { id: 'plan-1', steps } as unknown as OrchestrationPlan;
}

describe('selectEligibleSteps', () => {
  it('starts only steps whose dependencies are completed', () => {
    const p = plan([step('a', 'completed'), step('b', 'ready', ['a']), step('c', 'pending', ['b'])]);
    expect(selectEligibleSteps(p).map((s) => s.id)).toEqual(['b']);
  });

  it('returns nothing when every step is completed, instead of relaunching the first one', () => {
    const p = plan([step('a', 'completed'), step('b', 'completed', ['a'])]);
    expect(selectEligibleSteps(p)).toEqual([]);
  });

  it('never launches a running or completed step even when asked by id', () => {
    const p = plan([step('a', 'completed'), step('b', 'running', ['a'])]);
    expect(selectEligibleSteps(p, 'a')).toEqual([]);
    expect(selectEligibleSteps(p, 'b')).toEqual([]);
  });

  it('keeps a failed step eligible so it can be retried', () => {
    const p = plan([step('a', 'failed')]);
    expect(selectEligibleSteps(p, 'a').map((s) => s.id)).toEqual(['a']);
  });
});
