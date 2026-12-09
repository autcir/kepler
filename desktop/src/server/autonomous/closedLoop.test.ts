import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AutonomousMandate, ClosedLoopWorkflow, OrchestrationPlan, OrchestrationStep } from '../../shared/commandCenter';
import { CommandCenterStore } from '../store';
import { advanceClosedLoopExecution } from './closedLoop';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function step(id: string, status: OrchestrationStep['status'], dependsOnStepIds: string[] = []): OrchestrationStep {
  return { id, order: 1, title: id, verticalId: 'v02-backend', dependsOnStepIds, status, evidence: [] };
}

function fixture(steps: OrchestrationStep[]) {
  const dir = mkdtempSync(join(tmpdir(), 'kepler-closedloop-'));
  tempDirs.push(dir);
  const store = new CommandCenterStore(join(dir, 'state.json'));
  const plan = { id: 'plan-1', steps, evidence: [], stage: 'planning', projectId: 'prj-1', reviewComments: [] } as unknown as OrchestrationPlan;
  const now = new Date().toISOString();
  const wf = {
    id: 'clw-1',
    idempotencyKey: 'mnd-1:fp-1',
    mandateId: 'mnd-1',
    signalId: 'sig-1',
    projectId: 'prj-1',
    repositoryId: 'rep-1',
    repositoryFullName: 'autcir/demo',
    planId: plan.id,
    title: 'Remediation',
    severity: 'high',
    currentStage: 'executing',
    stageHistory: [],
    pullRequestStatus: 'not_applicable',
    requiresHumanAuthorization: false,
    estimatedCostUsd: 0,
    retryCount: 0,
    maxRetries: 3,
    recoveryAttempts: 0,
    createdAt: now,
    updatedAt: now,
  } as ClosedLoopWorkflow;
  const mandate = {
    id: 'mnd-1',
    title: 'Mandate',
    spentBudgetUsd: 0,
    workflowsCompletedTotal: 0,
    updatedAt: now,
  } as unknown as AutonomousMandate;
  store.getState().orchestrationPlans.push(plan);
  return { store, plan, wf, mandate };
}

describe('closed loop execution', () => {
  it('never marks plan steps completed when no runner executed them', async () => {
    const { store, plan, wf, mandate } = fixture([step('a', 'ready'), step('b', 'pending', ['a'])]);

    await advanceClosedLoopExecution(store, wf, mandate, 'test@kepler.local');

    expect(plan.steps.map((s) => s.status)).toEqual(['ready', 'pending']);
    expect(plan.steps.some((s) => s.completedAt)).toBe(false);
  });
});
