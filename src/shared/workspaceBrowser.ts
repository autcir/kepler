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
  saveEvidence(
    id: string,
    context: {
      page?: string;
      phase?: 'before' | 'after';
      outcome?: 'pass' | 'fail';
      baseCommitSha?: string;
    },
  ): Promise<BrowserReviewEvidence>;
  listEvidence(id: string): Promise<BrowserReviewEvidence[]>;
  revealEvidence(id: string, file: string): Promise<void>;
  selection(): Promise<{ url: string; text: string }>;
  enableAgent(): Promise<{ configPath: string; url: string; mcpScriptPath: string }>;
  disableAgent(): Promise<void>;
  close(): Promise<void>;
  onState(callback: (state: WorkspaceBrowserState) => void): () => void;
}

export function isPreviewLoopback(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
}

export function previewUrl(input: unknown): URL | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 2048 || /[\r\n\0]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol === 'https:') return parsed;
    if (parsed.protocol === 'http:' && isPreviewLoopback(parsed)) return parsed;
    return null;
  } catch {
    return null;
  }
}
