import { describe, expect, it } from 'vitest';
import { MACHINE_LIMITS, machineWaitReason, readMachine, runningHeavyPanes } from './machineLoad';

const quiet = { load1: 2, diskUsedPct: 50, swapUsedMb: 100 };
const heavyVertical = (id: string | undefined) => id === 'v12-release';

describe('machine gate for heavy panes', () => {
  it('lets a heavy pane start on a quiet machine', () => {
    expect(machineWaitReason(quiet, 1)).toBeUndefined();
  });

  it.each([
    [{ ...quiet, load1: 20 }, 0, 'load 20.0'],
    [{ ...quiet, diskUsedPct: 85 }, 0, 'disk 85%'],
    [{ ...quiet, swapUsedMb: 9000 }, 0, 'swap 9000'],
    [quiet, MACHINE_LIMITS.maxHeavyPanes, '2 heavy panes'],
  ])('waits for %j with %s heavy panes', (reading, panes, text) => {
    expect(machineWaitReason(reading, panes)).toContain(text);
  });

  it('reads real numbers from this machine', () => {
    const reading = readMachine();
    expect(reading.load1).toBeGreaterThanOrEqual(0);
    expect(reading.diskUsedPct).toBeGreaterThan(0);
    expect(reading.diskUsedPct).toBeLessThanOrEqual(100);
  });
});

describe('runningHeavyPanes', () => {
  it('counts a soliso proof by its label and a release pane by its vertical, in the running states only', () => {
    const panes = [
      { remoteProofLabel: 'kep-a', state: 'running' },
      { verticalId: 'v12-release', state: 'running' },
      { verticalId: 'v12-release', state: 'awaiting_input' },
      { verticalId: 'v12-release', state: 'idle' },
      { verticalId: 'v03-frontend', state: 'running' },
      { state: 'running' },
    ];
    expect(runningHeavyPanes(panes, heavyVertical)).toBe(3);
  });

  it('counts nothing on an idle machine', () => {
    expect(runningHeavyPanes([], heavyVertical)).toBe(0);
  });
});
