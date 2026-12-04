export interface WorkspaceEntry {
  name: string;
  path: string;
  directory: boolean;
  kind?: 'file' | 'directory';
  size?: number;
}

export interface WorkspaceText {
  path: string;
  text: string;
  revision?: string;
  mtime?: number;
  size?: number;
}

export interface WorkspaceMatch {
  path: string;
  line: number;
  text: string;
}

export interface WorkspaceGitState {
  branch: string;
  status?: string;
  patch?: string;
  stagedPatch?: string;
  stagedTree?: string | null;
  changed?: Array<{ path: string; status: string }>;
  diff?: string;
  clean?: boolean;
}

export type WorkspaceCommand = string;

export interface WorkspaceJob {
  id: string;
  label?: string;
  command?: string;
  status: 'running' | 'completed' | 'failed' | 'stopped';
  output: string;
  exitCode?: number | null;
  startedAt?: string;
  completedAt?: string;
}

export interface WorkspaceDefinition {
  path: string;
  line: number;
  character?: number;
}

export interface WorkspaceLanguageResult {
  suggestions: string[];
  diagnostics: Array<{ line: number; message: string; severity?: string }>;
}

export interface WorkspaceEditorBridge {
  currentFolder(): Promise<string | null>;
  chooseFolder?(): Promise<string | null>;
  chooseRepository(): Promise<string | null>;
  openFolder(hint?: string): Promise<string | null>;
  cloneGitHub(slug: string): Promise<string | null>;
  compatibleEditor(input: {
    action: 'list' | 'open' | 'install' | 'remove';
    id?: string;
    version?: string;
  }): Promise<string>;
  list(dir?: string): Promise<WorkspaceEntry[]>;
  create(path: string): Promise<WorkspaceText>;
  read(path: string): Promise<WorkspaceText>;
  save(file: { path: string; text: string; revision?: string }): Promise<WorkspaceText>;
  write?(path: string, text: string): Promise<{ ok: boolean; mtime?: number }>;
  search(query: string): Promise<WorkspaceMatch[]>;
  diff(): Promise<WorkspaceGitState>;
  git(action: {
    action: 'stage' | 'push' | 'commit' | 'pull-request';
    path?: string;
    branch?: string;
    message?: string;
    stagedTree?: string;
    title?: string;
    body?: string;
  }): Promise<string>;
  gitState?(): Promise<WorkspaceGitState>;
  jobs(): Promise<WorkspaceJob[]>;
  run(command: WorkspaceCommand): Promise<WorkspaceJob>;
  stop(id: string): Promise<void>;
  commands?(): Promise<Array<{ id: string; label: string; command: string }>>;
  runCommand?(id: string): Promise<WorkspaceJob>;
  job?(id: string): Promise<WorkspaceJob | null>;
  stopJob?(id: string): Promise<void>;
  suggest(path: string, source: string, line: number, character: number): Promise<WorkspaceLanguageResult>;
  definition(path: string, source: string, line: number, character: number): Promise<WorkspaceDefinition[]>;
  startShell(cols: number, rows: number): Promise<string>;
  readShell(id: string): Promise<{ output: string; exitCode?: number }>;
  writeShell(id: string, text: string): Promise<void>;
  resizeShell(id: string, cols: number, rows: number): Promise<void>;
  closeShell(id: string): Promise<void>;
}
