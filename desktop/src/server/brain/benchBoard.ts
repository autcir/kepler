import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { BenchBoard, BenchLastRun, BenchModelRow, BenchRouteRow } from '../../shared/benchBoard';
import {
  type EnginesState,
  type RouteTable,
  engineIsStopped,
  enginesStatePath,
  loadEnginesState,
  loadRouteTable,
  routeTablePath,
} from './routeTable';

export function benchStatusPath(env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  return env.KEPLER_BENCH_STATUS?.trim() || join(home, '.cache', 'er0s-porta', 'banco-kepler.json');
}

function stateOf(agent: string, model: string, engines: EnginesState | null): string {
  if (!engines) return 'sconosciuto';
  return engineIsStopped(agent, model, engines) ? 'fermo' : 'libero';
}

function average(values: number[]): number | undefined {
  return values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : undefined;
}

/** Pure: turns the two files into the page model. Routes are sorted by key, models by average points. */
export function buildBenchBoard(table: RouteTable | null, engines: EnginesState | null): BenchBoard {
  const routes: BenchRouteRow[] = Object.entries(table?.rotte ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, entries]) => {
      const [kind = key, level = '', duration = ''] = key.split(':');
      return {
        key,
        kind,
        level,
        duration,
        entries: entries.map((e) => ({
          agent: e.agente,
          model: e.modello,
          points: e.punti,
          seconds: e.secondi,
          state: stateOf(e.agente, e.modello, engines),
        })),
      };
    });

  const perModel = new Map<string, { agent: string; model: string; points: number[]; seconds: number[]; routes: number }>();
  for (const row of routes) {
    for (const e of row.entries) {
      const id = `${e.agent}\u0000${e.model}`;
      const acc = perModel.get(id) ?? { agent: e.agent, model: e.model, points: [], seconds: [], routes: 0 };
      acc.routes += 1;
      if (typeof e.points === 'number') acc.points.push(e.points);
      if (typeof e.seconds === 'number') acc.seconds.push(e.seconds);
      perModel.set(id, acc);
    }
  }
  const models: BenchModelRow[] = [...perModel.values()]
    .map((m) => ({
      agent: m.agent,
      model: m.model,
      routes: m.routes,
      averagePoints: average(m.points),
      averageSeconds: average(m.seconds),
      state: stateOf(m.agent, m.model, engines),
    }))
    .sort((a, b) => (b.averagePoints ?? -1) - (a.averagePoints ?? -1) || a.model.localeCompare(b.model));

  return {
    tableFound: table !== null,
    tableCreatedAt: table?.creato,
    routes,
    models,
    engines: Object.entries(engines?.motori ?? {}).map(([name, state]) => ({ name, state })),
  };
}

export function readLastBenchRun(path = benchStatusPath()): BenchLastRun | undefined {
  try {
    if (!existsSync(path)) return undefined;
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<BenchLastRun>;
    if (typeof raw.startedAt !== 'string' || typeof raw.finishedAt !== 'string') return undefined;
    return {
      startedAt: raw.startedAt,
      finishedAt: raw.finishedAt,
      exitCode: typeof raw.exitCode === 'number' ? raw.exitCode : null,
      durationMs: typeof raw.durationMs === 'number' ? raw.durationMs : 0,
      outputTail: typeof raw.outputTail === 'string' ? raw.outputTail.slice(-2000) : '',
    };
  } catch {
    return undefined;
  }
}

export function readBenchBoard(): BenchBoard {
  const board = buildBenchBoard(loadRouteTable(routeTablePath()), loadEnginesState(enginesStatePath()));
  board.lastRun = readLastBenchRun();
  return board;
}
