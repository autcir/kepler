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

export interface WorkspaceMatch {
  path: string;
  line: number;
  text: string;
}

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
  character?: number;
}

export interface WorkspaceLanguageResult {
  suggestions: string[];
  diagnostics: Array<{
    line: number;
    message: string;
    severity?: number;
  }>;
}

export interface WorkspaceEditorBridge {
  compatibleEditor(
    action:
      | { action: 'open' | 'list' }
      | { action: 'install'; id: string; version: string }
      | { action: 'remove'; id: string },
  ): Promise<string>;
  cloneGitHub(slug: string): Promise<string | null>;
  currentFolder(): Promise<string | null>;
  jobs(): Promise<WorkspaceJob[]>;
  run(command: WorkspaceCommand): Promise<WorkspaceJob>;
  stop(id: string): Promise<void>;
  chooseRepository(): Promise<string | null>;
  openFolder(hint?: string): Promise<string | null>;
  list(path: string): Promise<WorkspaceEntry[]>;
  create(path: string): Promise<WorkspaceText>;
  search(query: string): Promise<WorkspaceMatch[]>;
  read(path: string): Promise<WorkspaceText>;
  save(file: WorkspaceText): Promise<WorkspaceText>;
  diff(): Promise<WorkspaceGitState>;
  git(
    action:
      | { action: 'stage' | 'unstage' | 'discard'; path: string }
      | { action: 'stage-all' }
      | { action: 'commit'; message: string; stagedTree: string }
      | { action: 'branch'; name: string }
      | { action: 'push'; branch?: string }
      | { action: 'pull-request'; branch: string; title: string; body: string },
  ): Promise<string>;
  startShell(cols: number, rows: number): Promise<string>;
  readShell(id: string): Promise<{ output: string; exitCode?: number }>;
  writeShell(id: string, text: string): Promise<void>;
  resizeShell(id: string, cols: number, rows: number): Promise<void>;
  closeShell(id: string): Promise<void>;
  definition(path: string, text: string, line: number, character: number): Promise<WorkspaceDefinition[]>;
  suggest(path: string, text: string, line: number, character: number): Promise<WorkspaceLanguageResult>;
}
