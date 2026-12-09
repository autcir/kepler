export interface WorkspaceEntry {
  path: string;
  name: string;
  directory: boolean;
}

export interface WorkspaceText {
  path: string;
  text: string;
  revision: string;
}

export interface WorkspaceMatch {
  path: string;
  line: number;
  text: string;
}

export interface WorkspaceDefinition {
  path: string;
  line: number;
  column: number;
}

export interface WorkspaceLanguageResult {
  suggestions: string[];
  diagnostics: Array<{ line: number; message: string }>;
}

export type WorkspaceCommand =
  | 'dev'
  | 'test'
  | 'build'
  | 'compose-up'
  | 'compose-stop'
  | 'compose-status'
  | 'compose-logs';

export interface WorkspaceJob {
  id: string;
  command: WorkspaceCommand;
  status: 'running' | 'stopping' | 'finished' | 'failed';
  output: string;
  exitCode?: number | null;
}

export interface WorkspaceGitState {
  branch: string;
  status: string;
  patch: string;
  stagedPatch: string;
  stagedTree: string | null;
}

export interface WorkspaceEditorBridge {
  currentFolder(): Promise<string | null>;
  openFolder(hint?: string): Promise<string | null>;
  chooseRepository(): Promise<string | null>;
  cloneRepository(slug: string): Promise<string>;
  cloneGitHub(slug: string): Promise<string>;
  list(dir: string): Promise<WorkspaceEntry[]>;
  read(path: string): Promise<WorkspaceText>;
  create(path: string): Promise<WorkspaceText>;
  save(input: { path: string; revision: string; text: string }): Promise<WorkspaceText>;
  search(query: string): Promise<WorkspaceMatch[]>;
  suggest(path: string, text: string, line: number, character: number): Promise<WorkspaceLanguageResult>;
  definition(path: string, text: string, line: number, character: number): Promise<WorkspaceDefinition[]>;
  run(command: WorkspaceCommand): Promise<void>;
  stop(jobId: string): Promise<void>;
  jobs(): Promise<WorkspaceJob[]>;
  diff(): Promise<WorkspaceGitState>;
  git(input: {
    action: 'stage' | 'commit' | 'push' | 'pull-request';
    path?: string;
    message?: string;
    stagedTree?: string | null;
    branch?: string;
    title?: string;
    body?: string;
  }): Promise<string>;
  startShell(cols: number, rows: number): Promise<string>;
  readShell(id: string): Promise<{ output: string; exitCode?: number }>;
  writeShell(id: string, input: string): Promise<void>;
  resizeShell(id: string, cols: number, rows: number): Promise<void>;
  closeShell(id: string): Promise<void>;
  compatibleEditor(input: { action: 'open' | 'list' | 'install' | 'remove'; id?: string; version?: string }): Promise<string>;
}
