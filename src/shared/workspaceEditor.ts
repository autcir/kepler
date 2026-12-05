export type WorkspaceCommand =
  | 'dev'
  | 'test'
  | 'build'
  | 'compose-up'
  | 'compose-stop'
  | 'compose-status'
  | 'compose-logs';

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

export interface WorkspaceDefinition {
  path: string;
  line: number;
  column?: number;
}

export interface WorkspaceLanguageResult {
  suggestions: string[];
  diagnostics: Array<{ line: number; message: string; severity?: number }>;
}

export type CompatibleEditorAction =
  | { action: 'open' | 'list' }
  | { action: 'remove'; id: string }
  | { action: 'install'; id: string; version: string };

export interface WorkspaceEditorBridge {
  compatibleEditor(action: CompatibleEditorAction): Promise<string>;
  cloneGitHub(slug: string): Promise<string | null>;
  currentFolder(): Promise<string | null>;
  jobs(): Promise<WorkspaceJob[]>;
  run(command: WorkspaceCommand): Promise<void>;
  stop(id: string): Promise<void>;
  chooseRepository(): Promise<string | null>;
  openFolder(hint?: string): Promise<string | null>;
  list(path: string): Promise<WorkspaceEntry[]>;
  create(path: string): Promise<WorkspaceText>;
  search(query: string): Promise<WorkspaceMatch[]>;
  read(path: string): Promise<WorkspaceText>;
  save(file: { path: string; text: string; revision: string }): Promise<WorkspaceText>;
  diff(): Promise<WorkspaceGitState>;
  git(action: Record<string, unknown>): Promise<string>;
  startShell(cols: number, rows: number): Promise<string>;
  readShell(id: string): Promise<{ output: string; exitCode?: number }>;
  writeShell(id: string, text: string): Promise<void>;
  resizeShell(id: string, cols: number, rows: number): Promise<void>;
  closeShell(id: string): Promise<void>;
  definition(path: string, text: string, line: number, character: number): Promise<WorkspaceDefinition[]>;
  suggest(path: string, text: string, line: number, character: number): Promise<WorkspaceLanguageResult>;
}
