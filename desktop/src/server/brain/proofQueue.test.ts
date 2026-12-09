import { describe, expect, it } from 'vitest';
import type { OrchestrationPlan, OrchestrationStep } from '../../shared/commandCenter';
import {
  AVERAGE_PROOF_MS,
  applyProofQueuePositions,
  formatProofWait,
  orderProofQueue,
  proofQueueClassOf,
  proofQueueLine,
  proofQueueLineForStep,
  queueSummary,
  waitingProofEntries,
  type ProofQueueEntry,
} from './proofQueue';

function entry(stepId: string, queueClass: ProofQueueEntry['queueClass'], enqueuedAt: string): ProofQueueEntry {
  return { stepId, queueClass, enqueuedAt };
}

function waitingStep(id: string, over: Partial<OrchestrationStep> = {}): OrchestrationStep {
  return {
    id,
    order: 1,
    title: id,
    verticalId: 'v02-backend',
    dependsOnStepIds: [],
    status: 'ready',
    waitingForMachine: true,
    waitingSince: '2026-12-05T10:00:00.000Z',
    evidence: [],
    ...over,
  };
}

function plan(id: string, steps: OrchestrationStep[], updatedAt = '2026-12-05T10:00:00.000Z'): OrchestrationPlan {
  return { id, steps, updatedAt } as unknown as OrchestrationPlan;
}

describe('orderProofQueue', () => {
  it('gives three queued steps their position, first in first out inside the class', () => {
    const positions = orderProofQueue([
      entry('a', 'normal', '2026-12-05T10:00:00.000Z'),
      entry('b', 'normal', '2026-12-05T10:01:00.000Z'),
      entry('c', 'normal', '2026-12-05T10:02:00.000Z'),
    ]);

    expect(positions.map((p) => [p.stepId, p.position])).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ]);
    expect(positions[2]!.summary).toContain('position 3 of 3');
    expect(positions[2]!.summary).toContain('normal work');
  });

  it('lets a release step pass normal steps that arrived earlier', () => {
    const positions = orderProofQueue([
      entry('normal-early', 'normal', '2026-12-05T09:00:00.000Z'),
      entry('normal-late', 'normal', '2026-12-05T09:01:00.000Z'),
      entry('release-last', 'release', '2026-12-05T09:59:00.000Z'),
    ]);

    expect(positions.map((p) => p.stepId)).toEqual(['release-last', 'normal-early', 'normal-late']);
    expect(positions[0]!.position).toBe(1);
    expect(positions[0]!.queueClass).toBe('release');
  });

  it('ranks a correction after a release and before normal work', () => {
    const positions = orderProofQueue([
      entry('normal', 'normal', '2026-12-05T09:00:00.000Z'),
      entry('correction', 'correction', '2026-12-05T09:30:00.000Z'),
      entry('release', 'release', '2026-12-05T09:59:00.000Z'),
    ]);

    expect(positions.map((p) => p.stepId)).toEqual(['release', 'correction', 'normal']);
  });

  it('waits a whole wave for a step behind the two panes the machine allows at once', () => {
    const positions = orderProofQueue(
      [entry('a', 'normal', '1'), entry('b', 'normal', '2'), entry('c', 'normal', '3')],
      { proofsRunning: 0, concurrentSlots: 2 },
    );

    expect(positions.map((p) => p.waitMs)).toEqual([0, 0, AVERAGE_PROOF_MS]);
    expect(positions[0]!.summary).toContain('starting now');
    expect(positions[2]!.summary).toContain('about 4 min');
  });

  it('counts the proofs already running before the first queued step', () => {
    const [first] = orderProofQueue([entry('a', 'normal', '1')], { proofsRunning: 2, concurrentSlots: 2 });
    expect(first!.waitMs).toBe(AVERAGE_PROOF_MS);
  });

  it('keeps the given order when two steps share a class and a timestamp', () => {
    const positions = orderProofQueue([entry('first', 'normal', 'same'), entry('second', 'normal', 'same')]);
    expect(positions.map((p) => p.stepId)).toEqual(['first', 'second']);
  });
});

describe('proofQueueClassOf', () => {
  it('reads the release vertical as a release', () => {
    expect(proofQueueClassOf({ verticalId: 'v12-release', retryCount: 0 })).toBe('release');
  });

  it('reads a retried step as a correction', () => {
    expect(proofQueueClassOf({ verticalId: 'v02-backend', retryCount: 1 })).toBe('correction');
    expect(proofQueueClassOf({ verticalId: 'v02-backend' })).toBe('normal');
  });
});

describe('formatProofWait', () => {
  it('says now, minutes or hours as the estimate grows', () => {
    expect(formatProofWait(0)).toBe('starting now');
    expect(formatProofWait(4 * 60_000)).toBe('about 4 min');
    expect(formatProofWait(80 * 60_000)).toBe('about 1 h 20 min');
    expect(formatProofWait(120 * 60_000)).toBe('about 2 h');
  });
});

describe('the queue as the plan shows it', () => {
  it('collects the waiting heavy steps of every plan into one queue', () => {
    const planA = plan('plan-a', [waitingStep('a', { waitingSince: '2026-12-05T10:00:00.000Z' })]);
    const planB = plan('plan-b', [waitingStep('b', { waitingSince: '2026-12-05T10:05:00.000Z' })]);
    const entries = waitingProofEntries([planA, planB]);
    expect(entries.map((e) => e.stepId)).toEqual(['a', 'b']);
  });

  it('writes the place and the estimate into three waiting steps', () => {
    const steps = [
      waitingStep('s1', { waitingSince: '2026-12-05T10:00:00.000Z' }),
      waitingStep('s2', { waitingSince: '2026-12-05T10:01:00.000Z' }),
      waitingStep('s3', { waitingSince: '2026-12-05T10:02:00.000Z' }),
    ];
    const plans = [plan('plan-a', steps)];

    const positions = applyProofQueuePositions(plans, { reason: 'load 20.0 is above 16' });

    expect(positions.map((p) => p.position)).toEqual([1, 2, 3]);
    expect(steps[0]!.outputSummary).toContain('position 1 of 3');
    expect(steps[1]!.outputSummary).toContain('position 2 of 3');
    expect(steps[2]!.outputSummary).toContain('position 3 of 3');
    expect(steps[0]!.outputSummary).toContain('load 20.0 is above 16');
  });

  it('lets a release step in one plan pass a normal step in another', () => {
    const normal = waitingStep('normal', { waitingSince: '2026-12-05T09:00:00.000Z' });
    const release = waitingStep('release', { verticalId: 'v12-release', waitingSince: '2026-12-05T09:59:00.000Z' });
    const plans = [plan('plan-normal', [normal]), plan('plan-release', [release])];

    applyProofQueuePositions(plans);

    expect(release.outputSummary).toContain('position 1 of 2 (release)');
    expect(normal.outputSummary).toContain('position 2 of 2 (normal work)');
  });

  it('ignores a step that is not waiting and a step that is not ready', () => {
    const plans = [
      plan('plan-a', [
        waitingStep('running', { status: 'running' }),
        waitingStep('idle', { waitingForMachine: false }),
      ]),
    ];
    expect(waitingProofEntries(plans)).toEqual([]);
  });

  it('returns the line of one step with the machine reason, or nothing when it is not queued', () => {
    const plans = [plan('plan-a', [waitingStep('a')])];
    expect(proofQueueLineForStep(plans, 'a', { reason: 'disk 85% is above 80%' })).toContain('disk 85% is above 80%');
    expect(proofQueueLineForStep(plans, 'a')).toContain('position 1 of 1');
    expect(proofQueueLineForStep(plans, 'missing')).toBeUndefined();
  });

  it('builds a one-line summary for a position', () => {
    expect(queueSummary(2, 3, 'correction', 4 * 60_000)).toBe('Queued for soliso: position 2 of 3 (correction), about 4 min.');
    expect(proofQueueLine({ stepId: 'a', queueClass: 'normal', position: 1, waitMs: 0, summary: 'Queued for soliso: position 1 of 1 (normal work), starting now.' })).toBe(
      'Waiting to start. Queued for soliso: position 1 of 1 (normal work), starting now.',
    );
  });
});
