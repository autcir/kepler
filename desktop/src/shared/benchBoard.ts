/** What the bench page shows (KS-3): the route table, the result per model and the provider state, all read from files. */
export interface BenchRouteRow {
  key: string;
  kind: string;
  level: string;
  duration: string;
  entries: Array<{ agent: string; model: string; points?: number; seconds?: number; state: string }>;
}

export interface BenchModelRow {
  agent: string;
  model: string;
  routes: number;
  averagePoints?: number;
  averageSeconds?: number;
  state: string;
}

export interface BenchLastRun {
  startedAt: string;
  finishedAt: string;
  exitCode: number | null;
  durationMs: number;
  outputTail: string;
}

export interface BenchBoard {
  tableFound: boolean;
  tableCreatedAt?: string;
  routes: BenchRouteRow[];
  models: BenchModelRow[];
  engines: Array<{ name: string; state: string }>;
  lastRun?: BenchLastRun;
  /** Next scheduled morning run, when the job is configured. */
  nextRunAt?: string;
}
