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

export type WorkspaceCommand = 'dev' | 'test' | 'build' | 'compose-up' | 'compose-stop' | 'compose-status' | 'compose-logs';

export interface WorkspaceJob {
  id: string;
  command: WorkspaceCommand;
  output: string;
  status: 'running' | 'stopping' | 'finished' | 'failed';
  exitCode?: number | null;
}

export interface WorkspaceMatch {
  path: string;
  line: number;
  text: string;
}

export interface WorkspaceGitState {
  branch: string;
  status: string;
  patch: string;
  stagedPatch: string;
  stagedTree: string | null;
}

export type WorkspaceGitAction =
  | { action: 'stage'; path: string }
  | { action: 'commit'; message: string; stagedTree: string }
  | { action: 'push'; branch: string }
  | { action: 'pull-request'; branch: string; title: string; body: string };

export interface WorkspaceTerminalUpdate {
  output: string;
  exitCode?: number;
}

export interface WorkspaceDefinition { path: string; line: number }

export interface WorkspaceLanguageResult {
  suggestions: string[];
  diagnostics: { line: number; message: string; severity?: number }[];
}

export interface WorkspaceEditorBridge {
  compatibleEditor(action: { action: 'open' | 'list' } | { action: 'install' | 'remove'; id: string; version?: string }): Promise<string>;
  cloneGitHub(slug: string): Promise<string | null>;
  currentFolder(): Promise<string | null>;
  jobs(): Promise<WorkspaceJob[]>;
  run(command: WorkspaceCommand): Promise<void>;
  stop(id: string): Promise<void>;
  chooseRepository(): Promise<string | null>;
  openFolder(hint?: string): Promise<string | null>;
  create(path: string): Promise<WorkspaceText>;
  search(query: string): Promise<WorkspaceMatch[]>;
  list(path: string): Promise<WorkspaceEntry[]>;
  read(path: string): Promise<WorkspaceText>;
  save(file: WorkspaceText): Promise<WorkspaceText>;
  diff(): Promise<WorkspaceGitState>;
  git(action: WorkspaceGitAction): Promise<string>;
  startShell(cols: number, rows: number): Promise<string>;
  readShell(id: string): Promise<WorkspaceTerminalUpdate>;
  writeShell(id: string, text: string): Promise<void>;
  resizeShell(id: string, cols: number, rows: number): Promise<void>;
  closeShell(id: string): Promise<void>;
  definition(path: string, text: string, line: number, character: number): Promise<WorkspaceDefinition[]>;
  suggest(path: string, text: string, line: number, character: number): Promise<WorkspaceLanguageResult>;
}
