import { describe, expect, it } from 'vitest';
import { MACHINE_LIMITS, machineWaitReason, readMachine } from './machineLoad';

const quiet = { load1: 2, diskUsedPct: 50, swapUsedMb: 100 };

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
