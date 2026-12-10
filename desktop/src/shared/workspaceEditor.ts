export interface WorkspaceDefinition {
  root: string;
  name: string;
  branch?: string;
}

export interface WorkspaceEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  size?: number;
  language?: string;
}

export interface WorkspaceText {
  path: string;
  content: string;
  language?: string;
  sizeBytes: number;
  mtimeMs?: number;
  truncated?: boolean;
}

export interface WorkspaceMatch {
  path: string;
  line: number;
  column?: number;
  preview: string;
}

export interface WorkspaceGitState {
  branch: string;
  ahead?: number;
  behind?: number;
  clean: boolean;
  modified: string[];
  untracked: string[];
  staged: string[];
}

export interface WorkspaceJob {
  id: string;
  command: string;
  status: 'running' | 'exited' | 'failed';
  exitCode?: number | null;
  startedAt: string;
  output?: string;
}

export type WorkspaceCommand =
  | { action: 'list' }
  | { action: 'open' }
  | { action: 'install'; id: string; version?: string }
  | { action: 'remove'; id: string };

export interface WorkspaceLanguageResult {
  symbol: string;
  definitions: Array<{ path: string; line: number; column: number; kind?: string; signature?: string }>;
  suggestions: string[];
}

export interface WorkspaceEditorBridge {
  compatibleEditor: (cmd: WorkspaceCommand) => Promise<string>;
  cloneGitHub: (slug: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
  currentFolder: () => Promise<WorkspaceDefinition | null>;
  jobs: () => Promise<WorkspaceJob[]>;
  run: (command: string) => Promise<WorkspaceJob>;
  stop: (id: string) => Promise<void>;
  chooseRepository: () => Promise<string | null>;
  openFolder: (hint?: string) => Promise<WorkspaceDefinition | null>;
  list: (path?: string) => Promise<WorkspaceEntry[]>;
  create: (path: string) => Promise<void>;
  search: (query: string) => Promise<WorkspaceMatch[]>;
  read: (path: string) => Promise<WorkspaceText>;
  save: (file: { path: string; content: string }) => Promise<void>;
  diff: () => Promise<string>;
  git: (action: { action: 'status' | 'pull' | 'push' | 'commit'; message?: string }) => Promise<WorkspaceGitState | string>;
  startShell: (cols: number, rows: number) => Promise<string>;
  readShell: (id: string) => Promise<string>;
  writeShell: (id: string, text: string) => Promise<void>;
  resizeShell: (id: string, cols: number, rows: number) => Promise<void>;
  closeShell: (id: string) => Promise<void>;
  definition: (path: string, text: string, line: number, character: number) => Promise<WorkspaceLanguageResult>;
  suggest: (path: string, text: string, line: number, character: number) => Promise<WorkspaceLanguageResult>;
}
