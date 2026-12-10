import type { WorkspaceBrowserBridge } from './workspaceBrowser';
import type { WorkspaceEditorBridge } from './workspaceEditor';

export interface YojiBridge {
  isMac?: boolean;
  os?: 'darwin' | 'win32' | 'linux' | string;
  getConfig?: () => Promise<Record<string, unknown>>;
  onConfig?: (cb: (cfg: Record<string, unknown>) => void) => () => void;
  openMain?: (payload?: unknown) => Promise<void> | void;
  openQuickAdd?: () => Promise<void> | void;
  resizeWindow?: (height: number) => void;
  shareUndo?: (undo: unknown) => void;
  requestCommandCenter?: (req: {
    path: string;
    method?: string;
    authorization?: string | null;
    body?: string;
  }) => Promise<{ status: number; text: string }>;
  installWorkspaceUpdate?: (version: string) => Promise<{ version: string } | null>;
  workspaceBrowser?: WorkspaceBrowserBridge;
  workspaceEditor?: WorkspaceEditorBridge & {
    compatibleEditor?: (input: { action: 'list' | 'open' | 'install' | 'remove'; id?: string; version?: string }) => Promise<string>;
    currentFolder?: () => Promise<string | null>;
  };
  [key: string]: unknown;
}
