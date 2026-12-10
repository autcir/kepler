export interface BenchLastRun {
  startedAt: string;
  finishedAt: string;
  exitCode: number | null;
  durationMs: number;
  outputTail: string;
}

export interface BenchModelRow {
  agent: string;
  model: string;
  routes: number;
  averagePoints?: number;
  averageSeconds?: number;
  state: string;
}

export interface BenchRouteEntry {
  agent: string;
  model: string;
  points?: number;
  seconds?: number;
  state: string;
}

export interface BenchRouteRow {
  key: string;
  kind: string;
  level: string;
  duration: string;
  entries: BenchRouteEntry[];
}

export interface BenchBoard {
  tableFound: boolean;
  tableCreatedAt?: string;
  lastRun?: BenchLastRun;
  nextRunAt?: string;
  routes: BenchRouteRow[];
  models: BenchModelRow[];
  engines: Array<{ name: string; state: string }>;
}
