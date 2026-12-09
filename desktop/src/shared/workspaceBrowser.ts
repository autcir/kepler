export interface WorkspaceBrowserState {
  url: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
}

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
  action(action: 'back' | 'forward' | 'reload' | 'stop'): Promise<void>;
  selection(): Promise<{ url: string; text: string }>;
  enableAgent(): Promise<{ configPath: string; mcpScriptPath: string; origin?: string }>;
  disableAgent(): Promise<void>;
  saveEvidence(
    sessionId: string,
    context?: { phase?: 'before' | 'after'; outcome?: 'pass' | 'fail'; baseCommitSha?: string },
  ): Promise<string>;
  listEvidence(sessionId: string): Promise<BrowserReviewEvidence[]>;
  revealEvidence(sessionId: string, file: string): Promise<void>;
  close(): Promise<void>;
  onState(cb: (state: WorkspaceBrowserState) => void): () => void;
}

export function isPreviewLoopback(url: URL): boolean {
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
}

export function previewUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    // Credentials in the URL would be handed to every page the preview opens.
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol === 'https:') return parsed;
    if (parsed.protocol === 'http:' && isPreviewLoopback(parsed)) return parsed;
    return null;
  } catch {
    return null;
  }
}
