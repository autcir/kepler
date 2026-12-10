export interface WorkspaceDefinition {
  id: string;
  name: string;
  rootPath: string;
  projectId?: string;
  repositoryId?: string;
}

export interface WorkspaceEntry {
  path: string;
  name: string;
  kind: 'file' | 'directory';
  size?: number;
}

export interface WorkspaceText {
  path: string;
  text: string;
  size: number;
  truncated?: boolean;
}

export interface WorkspaceMatch {
  path: string;
  line: number;
  column?: number;
  text: string;
}

export interface WorkspaceGitState {
  branch: string;
  dirty: boolean;
  ahead?: number;
  behind?: number;
  changedFiles: Array<{ path: string; status: string }>;
}

export interface WorkspaceCommand {
  id: string;
  label: string;
  command: string;
  args?: string[];
}

export interface WorkspaceJob {
  id: string;
  command: string;
  status: 'running' | 'succeeded' | 'failed';
  output: string;
  exitCode?: number | null;
  startedAt: string;
  finishedAt?: string;
}

export interface WorkspaceLanguageResult {
  suggestions: Array<{ label: string; kind?: string; detail?: string }>;
  hover?: { contents: string };
}

export interface WorkspaceEditorBridge {
  openWorkspace?: (path: string) => Promise<WorkspaceDefinition>;
  listEntries?: (subdir?: string) => Promise<WorkspaceEntry[]>;
  readFile?: (path: string) => Promise<WorkspaceText>;
  writeFile?: (path: string, text: string) => Promise<{ bytes: number }>;
  search?: (query: string) => Promise<WorkspaceMatch[]>;
  gitState?: () => Promise<WorkspaceGitState>;
  complete?: (input: { path: string; source: string; offset: number; prefix: string }) => Promise<WorkspaceLanguageResult>;
  definitions?: (input: { path: string; line: number; column: number }) => Promise<WorkspaceDefinition[]>;
  runCommand?: (command: string) => Promise<WorkspaceJob>;
  writeTerminal?: (sessionId: string, data: string) => Promise<void>;
  resizeTerminal?: (sessionId: string, cols: number, rows: number) => Promise<void>;
  onTerminalData?: (listener: (ev: { sessionId: string; chunk: string }) => void) => () => void;
}
