import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { benchStatusPath, buildBenchBoard, readLastBenchRun } from './benchBoard';
import { MorningBench, nextRunTime, parseBenchCommand } from './morningBench';
import type { RouteTable } from './routeTable';

const table: RouteTable = {
  creato: '2026-12-06',
  rotte: {
    'sql:medio:breve': [{ agente: 'opencode', modello: 'opencode/big-pickle', punti: 80, secondi: 20 }],
    'codice:medio:breve': [
      { agente: 'opencode', modello: 'opencode/big-pickle', punti: 90, secondi: 40 },
      { agente: 'claude', modello: 'sonnet', punti: 70, secondi: 100 },
    ],
  },
};

describe('buildBenchBoard', () => {
  it('lists routes by key and averages points and seconds per model', () => {
    const board = buildBenchBoard(table, { motori: { 'OpenCode [opencode/big-pickle]': 'FERMO' } });
    expect(board.tableFound).toBe(true);
    expect(board.routes.map((r) => r.key)).toEqual(['codice:medio:breve', 'sql:medio:breve']);
    expect(board.routes[0]).toMatchObject({ kind: 'codice', level: 'medio', duration: 'breve' });
    const pickle = board.models.find((m) => m.model === 'opencode/big-pickle')!;
    expect(pickle).toMatchObject({ routes: 2, averagePoints: 85, averageSeconds: 30, state: 'fermo' });
    expect(board.models[0].model).toBe('opencode/big-pickle');
    expect(board.engines).toEqual([{ name: 'OpenCode [opencode/big-pickle]', state: 'FERMO' }]);
  });

  it('reports a missing table without throwing', () => {
    expect(buildBenchBoard(null, null)).toMatchObject({ tableFound: false, routes: [], models: [], engines: [] });
  });
});

describe('morning bench job', () => {
  it('computes the next 06:30, today if still ahead and tomorrow otherwise', () => {
    const before = nextRunTime(new Date(2026, 11, 6, 5, 0, 0));
    expect([before.getDate(), before.getHours(), before.getMinutes()]).toEqual([6, 6, 30]);
    const after = nextRunTime(new Date(2026, 11, 6, 6, 30, 0));
    expect([after.getDate(), after.getHours(), after.getMinutes()]).toEqual([7, 6, 30]);
  });

  it('accepts only a JSON array of strings as command', () => {
    expect(parseBenchCommand('["/bin/echo","a"]')).toEqual(['/bin/echo', 'a']);
    expect(parseBenchCommand('/bin/echo a')).toBeNull();
    expect(parseBenchCommand('[]')).toBeNull();
    expect(parseBenchCommand('[1]')).toBeNull();
    expect(parseBenchCommand(undefined)).toBeNull();
  });

  it('runs the command, records exit code and redacted output, and the page reads it back', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kepler-bench-'));
    const statusPath = join(dir, 'status.json');
    const job = new MorningBench({ command: [process.execPath, '-e', 'console.log("bench ok")'], statusPath });
    const record = await job.runNow();
    expect(record?.exitCode).toBe(0);
    expect(JSON.parse(readFileSync(statusPath, 'utf8')).outputTail).toContain('bench ok');
    expect(readLastBenchRun(statusPath)?.exitCode).toBe(0);
    const failing = new MorningBench({ command: [process.execPath, '-e', 'process.exit(3)'], statusPath });
    expect((await failing.runNow())?.exitCode).toBe(3);
  });

  it('does not start a second run while one is going', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kepler-bench-'));
    const job = new MorningBench({ command: [process.execPath, '-e', 'setTimeout(()=>{},300)'], statusPath: join(dir, 's.json') });
    const first = job.runNow();
    expect(await job.runNow()).toBeNull();
    await first;
  });

  it('ignores a broken status file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kepler-bench-'));
    const p = join(dir, 'bad.json');
    writeFileSync(p, '{nope');
    expect(readLastBenchRun(p)).toBeUndefined();
    expect(benchStatusPath({ KEPLER_BENCH_STATUS: '/x/s.json' }, '/h')).toBe('/x/s.json');
  });
});
