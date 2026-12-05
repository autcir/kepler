import { statfsSync, readFileSync } from 'node:fs';
import { homedir, loadavg } from 'node:os';

export interface MachineReading {
  /** One-minute load average. */
  load1: number;
  /** Percent of the home filesystem in use. */
  diskUsedPct: number;
  /** Swap in use, in MiB. */
  swapUsedMb: number;
}

export interface MachineLimits {
  maxLoad: number;
  maxDiskPct: number;
  maxSwapMb: number;
  /** Panes that prove on soliso or compile at the same time. */
  maxHeavyPanes: number;
}

/** Thresholds from the owner's lessons: load 16 (27/11), disk 80% (29/11), at most 2 agents that prove (28/11). */
export const MACHINE_LIMITS: MachineLimits = { maxLoad: 16, maxDiskPct: 80, maxSwapMb: 8192, maxHeavyPanes: 2 };

function readSwapUsedMb(): number {
  try {
    const fields = new Map<string, number>();
    for (const line of readFileSync('/proc/meminfo', 'utf8').split('\n')) {
      const match = /^(SwapTotal|SwapFree):\s+(\d+) kB/.exec(line);
      if (match) fields.set(match[1], Number(match[2]));
    }
    return Math.max(0, ((fields.get('SwapTotal') ?? 0) - (fields.get('SwapFree') ?? 0)) / 1024);
  } catch {
    return 0;
  }
}

function readDiskUsedPct(): number {
  try {
    const fs = statfsSync(homedir());
    return fs.blocks > 0 ? ((fs.blocks - fs.bavail) / fs.blocks) * 100 : 0;
  } catch {
    return 0;
  }
}

export function readMachine(): MachineReading {
  return { load1: loadavg()[0] ?? 0, diskUsedPct: readDiskUsedPct(), swapUsedMb: readSwapUsedMb() };
}

/** The reason a heavy pane must wait, or undefined when the machine can take it. */
export function machineWaitReason(reading: MachineReading, heavyPanesRunning: number, limits: MachineLimits = MACHINE_LIMITS): string | undefined {
  if (reading.load1 > limits.maxLoad) return `load ${reading.load1.toFixed(1)} is above ${limits.maxLoad}`;
  if (reading.diskUsedPct > limits.maxDiskPct) return `disk ${reading.diskUsedPct.toFixed(0)}% is above ${limits.maxDiskPct}%`;
  if (reading.swapUsedMb > limits.maxSwapMb) return `swap ${Math.round(reading.swapUsedMb)} MiB is above ${limits.maxSwapMb} MiB`;
  if (heavyPanesRunning >= limits.maxHeavyPanes) return `${heavyPanesRunning} heavy panes already run (limit ${limits.maxHeavyPanes})`;
  return undefined;
}

/** Heavy panes (soliso proofs and release panes) running now: they already occupy the queue's first slots. */
export function runningHeavyPanes(
  sessions: { remoteProofLabel?: string; verticalId?: string; state?: string }[],
  isHeavyVertical: (verticalId: string | undefined) => boolean,
): number {
  return sessions.filter(
    (s) => (s.remoteProofLabel || isHeavyVertical(s.verticalId)) && (s.state === 'running' || s.state === 'awaiting_input'),
  ).length;
}
