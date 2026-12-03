export interface WorkspaceBrowserState {
  url: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
}

export type WorkspaceBrowserAction = 'back' | 'forward' | 'reload' | 'stop';

export interface BrowserReviewEvidence {
  file: string;
  capturedAt: string;
  page?: string;
  phase?: 'before' | 'after';
  outcome?: 'pass' | 'fail';
  baseCommitSha?: string;
}

export interface WorkspaceBrowserBridge {
  layout(bounds: { x: number; y: number; width: number; height: number } | null): Promise<void>;
  navigate(url: string): Promise<void>;
  action(action: WorkspaceBrowserAction): Promise<void>;
  saveEvidence(sessionId: string, context: Pick<BrowserReviewEvidence, 'phase' | 'outcome' | 'baseCommitSha'>): Promise<string>;
  listEvidence(sessionId: string): Promise<BrowserReviewEvidence[]>;
  revealEvidence(sessionId: string, file: string): Promise<void>;
  selection(): Promise<{ url: string; text: string }>;
  enableAgent(): Promise<{ endpoint: string; configPath: string; mcpScriptPath: string }>;
  disableAgent(): Promise<void>;
  close(): Promise<void>;
  onState(callback: (state: WorkspaceBrowserState) => void): () => void;
}

export function isPreviewLoopback(url: URL): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

export function previewUrl(input: unknown): URL | null {
  if (typeof input !== 'string' || input.length > 4096) return null;
  try {
    const url = new URL(input);
    const loopback = isPreviewLoopback(url);
    if (url.username || url.password) return null;
    return url.protocol === 'https:' || (url.protocol === 'http:' && loopback) ? url : null;
  } catch {
    return null;
  }
}
