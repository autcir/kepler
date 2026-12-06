import { execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { BenchLastRun } from '../../shared/benchBoard';
import { redactSecrets } from '../security';
import { benchStatusPath } from './benchBoard';

/** Next occurrence of HH:MM local time strictly after `now`. */
export function nextRunTime(now: Date, hour = 6, minute = 30): Date {
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
  return next;
}

/**
 * The bench command as a JSON array of strings (`["/path/banco.sh","--all"]`), run without a shell.
 * Returns null when unset or not a non-empty array of strings: the job then stays off.
 */
export function parseBenchCommand(raw: string | undefined): string[] | null {
  if (!raw?.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((p) => typeof p === 'string' && p.length > 0)) {
      return parsed as string[];
    }
  } catch {
    // not JSON: the job stays off
  }
  return null;
}

export interface MorningBenchOptions {
  command: string[];
  statusPath?: string;
  hour?: number;
  minute?: number;
  timeoutMs?: number;
  now?: () => Date;
}

/** KS-3: the morning model bench as a Kepler job. Runs the configured command at 06:30 and records the result for the bench page. */
export class MorningBench {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  nextRunAt?: Date;

  constructor(private readonly opts: MorningBenchOptions) {}

  start(): void {
    this.schedule();
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const now = (this.opts.now ?? (() => new Date()))();
    this.nextRunAt = nextRunTime(now, this.opts.hour ?? 6, this.opts.minute ?? 30);
    // A timeout longer than 2^31 ms would fire at once; a day is far below it.
    this.timer = setTimeout(() => {
      void this.runNow().finally(() => this.schedule());
    }, this.nextRunAt.getTime() - now.getTime());
    this.timer.unref?.();
  }

  /** One run. A run still going is not started twice. */
  async runNow(): Promise<BenchLastRun | null> {
    if (this.running) return null;
    this.running = true;
    const startedAt = new Date();
    const [file, ...args] = this.opts.command;
    const result = await new Promise<{ code: number | null; output: string }>((resolve) => {
      execFile(file, args, { timeout: this.opts.timeoutMs ?? 2 * 60 * 60_000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
        const code = error ? (typeof (error as NodeJS.ErrnoException & { code?: unknown }).code === 'number' ? ((error as { code: number }).code) : 1) : 0;
        resolve({ code, output: `${stdout}${stderr}${error && code === 1 ? `\n${error.message}` : ''}` });
      });
    });
    const finishedAt = new Date();
    const record: BenchLastRun = {
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      exitCode: result.code,
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      outputTail: redactSecrets(result.output).slice(-2000),
    };
    try {
      const path = this.opts.statusPath ?? benchStatusPath();
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(record, null, 2));
    } catch {
      // the page then shows no last run; the job result is not lost to the server
    }
    this.running = false;
    return record;
  }
}

let active: MorningBench | null = null;

/** Starts the job when `KEPLER_BENCH_COMMAND` holds a JSON array command; otherwise the job stays off. */
export function startMorningBenchFromEnv(env: NodeJS.ProcessEnv = process.env): MorningBench | null {
  const command = parseBenchCommand(env.KEPLER_BENCH_COMMAND);
  if (!command) return null;
  active?.stop();
  active = new MorningBench({ command });
  active.start();
  return active;
}

export function activeMorningBench(): MorningBench | null {
  return active;
}
