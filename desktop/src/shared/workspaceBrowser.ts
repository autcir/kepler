export interface BrowserReviewEvidence {
  id: string;
  sessionId?: string;
  url: string;
  title?: string;
  context?: string;
  capturedAt: string;
  screenshotDataUrl?: string;
  filePath?: string;
  fileName?: string;
  notes?: string;
}

export interface WorkspaceBrowserState {
  visible: boolean;
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  agentActive?: boolean;
  lastError?: string;
  evidence?: BrowserReviewEvidence[];
}

export interface WorkspaceBrowserBridge {
  layout: (bounds: { x: number; y: number; width: number; height: number; visible: boolean }) => Promise<void>;
  navigate: (url: string) => Promise<void>;
  action: (action: 'back' | 'forward' | 'reload' | 'stop') => Promise<void>;
  saveEvidence: (id: string, context?: string) => Promise<BrowserReviewEvidence | null>;
  listEvidence: (id: string) => Promise<BrowserReviewEvidence[]>;
  revealEvidence: (id: string, file: string) => Promise<void>;
  selection: () => Promise<string>;
  enableAgent: () => Promise<void>;
  disableAgent: () => Promise<void>;
  close: () => Promise<void>;
  onState: (callback: (state: WorkspaceBrowserState) => void) => () => void;
}

export function isPreviewLoopback(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

export function previewUrl(raw?: string): URL | null {
  if (!raw || !raw.trim()) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  if (parsed.username || parsed.password) return null;
  if (parsed.protocol === 'https:') return parsed;
  if (parsed.protocol === 'http:' && isPreviewLoopback(parsed)) return parsed;
  return null;
}
