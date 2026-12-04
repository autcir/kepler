export interface WorkspaceBrowserState {
  url: string;
  title?: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
}

export interface BrowserReviewEvidence {
  id?: string;
  sessionId?: string;
  baseCommitSha?: string;
  url: string;
  title?: string;
  outcome: 'pass' | 'fail' | 'blocked' | 'note';
  notes?: string;
  file?: string;
  capturedAt: string;
  page?: string;
  phase?: string;
  screenshotPath?: string;
  screenshotDataUrl?: string;
  consoleErrors?: string[];
  createdAt?: string;
}

export interface WorkspaceBrowserBridge {
  navigate(url: string): Promise<void>;
  action(action: 'back' | 'forward' | 'reload' | 'stop' | 'devtools'): Promise<void>;
  back?(): Promise<void>;
  forward?(): Promise<void>;
  reload?(): Promise<void>;
  stop?(): Promise<void>;
  close(): Promise<void>;
  layout(bounds: { x: number; y: number; width: number; height: number } | null): Promise<void>;
  onState(cb: (state: WorkspaceBrowserState) => void): () => void;
  saveEvidence(
    id: string,
    context?: {
      page?: string;
      phase?: string;
      note?: string;
      baseCommitSha?: string;
      outcome?: BrowserReviewEvidence['outcome'];
    },
  ): Promise<BrowserReviewEvidence>;
  captureEvidence?(input: {
    sessionId?: string;
    baseCommitSha?: string;
    outcome: BrowserReviewEvidence['outcome'];
    notes?: string;
  }): Promise<BrowserReviewEvidence>;
  listEvidence(sessionId?: string): Promise<BrowserReviewEvidence[]>;
  revealEvidence(id: string, file?: string): Promise<void>;
  selection(): Promise<{ url: string; text: string }>;
  getSelection?(): Promise<{ url: string; text: string } | null>;
  enableAgent(): Promise<{ configPath: string; mcpScriptPath?: string; token?: string; url?: string }>;
  disableAgent(): Promise<void>;
}

export function isPreviewLoopback(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
}

export function previewUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.protocol === 'http:' && !isPreviewLoopback(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}
