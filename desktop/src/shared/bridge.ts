import type { WorkspaceBrowserBridge } from './workspaceBrowser';
import type { WorkspaceEditorBridge } from './workspaceEditor';

export interface ConfigState {
  [key: string]: unknown;
}

export interface YojiConfig {
  [key: string]: unknown;
}

export interface MediaEvent {
  [key: string]: unknown;
}

export interface NavEvent {
  [key: string]: unknown;
}

export interface PairingStart {
  code?: string;
  url?: string;
  [key: string]: unknown;
}

export interface YojiBridge {
  installWorkspaceUpdate?: (version: string) => Promise<{ ok: boolean; error?: string } | boolean>;
  workspaceEditor?: WorkspaceEditorBridge;
  requestCommandCenter?: (input: {
    path: string;
    method: string;
    authorization: string | null;
    body?: string;
  }) => Promise<{ status: number; text: string }>;
  workspaceBrowser?: WorkspaceBrowserBridge;
  isMac?: boolean;
  os?: string;
  wayland?: boolean;
  [key: string]: unknown;
}
