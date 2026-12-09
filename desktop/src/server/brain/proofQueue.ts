import type { OrchestrationPlan, OrchestrationStep } from '../../shared/commandCenter';
import { MACHINE_LIMITS } from '../integrations/machineLoad';
import { RELEASE_VERTICAL_ID } from './launchPolicy';

/**
 * Single ordered queue for the heavy panes that prove on soliso. Today the machine gate only says
 * "wait": whoever arrives first passes first and a proof can wait a quarter of an hour without a
 * visible place. This module orders the queue by class and gives every waiting step a position and an
 * estimated start, so the person reading the plan sees where their proof stands.
 */

/** Who waits first at the single proof queue: a release, then a correction, then normal work. */
export type ProofQueueClass = 'release' | 'correction' | 'normal';

/** Lower rank runs first. The class decides the order, never the arrival time. */
export const PROOF_QUEUE_RANK: Record<ProofQueueClass, number> = { release: 0, correction: 1, normal: 2 };

/** Average time a proof on soliso takes, used for the estimate shown to the person waiting. */
export const AVERAGE_PROOF_MS = 4 * 60 * 1000;

export interface ProofQueueEntry {
  stepId: string;
  queueClass: ProofQueueClass;
  /** When the step joined the queue (ISO). Inside a class the queue is first in, first out. */
  enqueuedAt: string;
}

export interface ProofQueuePosition {
  stepId: string;
  queueClass: ProofQueueClass;
  /** 1-based place in the queue. */
  position: number;
  /** How long before the proof is expected to start, in milliseconds. */
  waitMs: number;
  /** One sentence for the step: place, class and estimate. */
  summary: string;
}

/** A step is a release, a correction (a retry after a red result) or normal work. */
export function proofQueueClassOf(step: Pick<OrchestrationStep, 'verticalId' | 'retryCount'>): ProofQueueClass {
  if (step.verticalId === RELEASE_VERTICAL_ID) return 'release';
  if ((step.retryCount ?? 0) > 0) return 'correction';
  return 'normal';
}

function compareEntries(a: { entry: ProofQueueEntry; index: number }, b: { entry: ProofQueueEntry; index: number }): number {
  const byClass = PROOF_QUEUE_RANK[a.entry.queueClass] - PROOF_QUEUE_RANK[b.entry.queueClass];
  if (byClass !== 0) return byClass;
  const byTime = a.entry.enqueuedAt.localeCompare(b.entry.enqueuedAt);
  if (byTime !== 0) return byTime;
  // Equal timestamps keep the order they were given in, so the queue is stable across ticks.
  return a.index - b.index;
}

/** Whole waves of proofs that must finish before a position starts, with two panes allowed at once. */
function waitMsForPosition(position: number, proofsRunning: number, concurrentSlots: number, averageMs: number): number {
  const slots = Math.max(1, concurrentSlots);
  const waves = Math.floor((Math.max(0, proofsRunning) + position - 1) / slots);
  return waves * averageMs;
}

export interface ProofQueueOptions {
  /** Proofs already running, which occupy the first slots. */
  proofsRunning?: number;
  /** How many heavy panes the machine allows at once. */
  concurrentSlots?: number;
  averageMs?: number;
}

/** Orders the entries and gives each one its position and estimated start. Pure: callers own the state. */
export function orderProofQueue(entries: ProofQueueEntry[], options: ProofQueueOptions = {}): ProofQueuePosition[] {
  const proofsRunning = Math.max(0, options.proofsRunning ?? 0);
  const concurrentSlots = options.concurrentSlots ?? MACHINE_LIMITS.maxHeavyPanes;
  const averageMs = options.averageMs ?? AVERAGE_PROOF_MS;
  const ordered = entries.map((entry, index) => ({ entry, index })).sort(compareEntries);
  return ordered.map(({ entry }, index) => {
    const position = index + 1;
    const waitMs = waitMsForPosition(position, proofsRunning, concurrentSlots, averageMs);
    return {
      stepId: entry.stepId,
      queueClass: entry.queueClass,
      position,
      waitMs,
      summary: queueSummary(position, ordered.length, entry.queueClass, waitMs),
    };
  });
}

/** "starting now", "about 8 min" or "about 1 h 20 min". */
export function formatProofWait(ms: number): string {
  if (ms <= 0) return 'starting now';
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `about ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `about ${hours} h` : `about ${hours} h ${rest} min`;
}

const CLASS_LABEL: Record<ProofQueueClass, string> = { release: 'release', correction: 'correction', normal: 'normal work' };

export function queueSummary(position: number, total: number, queueClass: ProofQueueClass, waitMs: number): string {
  return `Queued for soliso: position ${position} of ${total} (${CLASS_LABEL[queueClass]}), ${formatProofWait(waitMs)}.`;
}

/** One line for a plan step: keeps the machine reason and adds the place in the queue. */
export function proofQueueLine(position: ProofQueuePosition, reason?: string): string {
  const head = reason ? `Waiting to start: ${reason}. ` : 'Waiting to start. ';
  return `${head}${position.summary}`;
}

/**
 * The heavy steps of every plan that are waiting for the machine. They form the one queue the owner
 * asked for, so a release in any plan passes a normal step in any other plan.
 */
export function waitingProofEntries(plans: OrchestrationPlan[]): ProofQueueEntry[] {
  const entries: ProofQueueEntry[] = [];
  for (const plan of plans) {
    for (const step of plan.steps) {
      if (!step.waitingForMachine || step.status !== 'ready') continue;
      entries.push({
        stepId: step.id,
        queueClass: proofQueueClassOf(step),
        enqueuedAt: step.waitingSince ?? plan.updatedAt,
      });
    }
  }
  return entries;
}

/** The line for one waiting step, or undefined when it is not in the queue. */
export function proofQueueLineForStep(
  plans: OrchestrationPlan[],
  stepId: string,
  options: ProofQueueOptions & { reason?: string } = {},
): string | undefined {
  const position = orderProofQueue(waitingProofEntries(plans), options).find((p) => p.stepId === stepId);
  return position ? proofQueueLine(position, options.reason) : undefined;
}

/**
 * Writes the place and the estimate of every waiting step into its summary, so the plan shows the
 * queue everywhere it is read. Returns the ordered positions for callers that dispatch next.
 */
export function applyProofQueuePositions(
  plans: OrchestrationPlan[],
  options: ProofQueueOptions & { reason?: string } = {},
): ProofQueuePosition[] {
  const positions = orderProofQueue(waitingProofEntries(plans), options);
  const byStep = new Map(positions.map((p) => [p.stepId, p]));
  for (const plan of plans) {
    for (const step of plan.steps) {
      const position = byStep.get(step.id);
      if (position) step.outputSummary = proofQueueLine(position, options.reason);
    }
  }
  return positions;
}
