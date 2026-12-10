export interface WorkspaceBrowserState {
  url: string;
  title?: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
}

export interface BrowserReviewEvidence {
  id: string;
  url: string;
  title?: string;
  capturedAt: string;
  screenshotDataUrl?: string;
  consoleErrors?: string[];
  notes?: string;
}

export interface WorkspaceBrowserBridge {
  getState: () => Promise<WorkspaceBrowserState>;
  navigate: (url: string) => Promise<WorkspaceBrowserState>;
  goBack: () => Promise<WorkspaceBrowserState>;
  goForward: () => Promise<WorkspaceBrowserState>;
  reload: () => Promise<WorkspaceBrowserState>;
  stop: () => Promise<WorkspaceBrowserState>;
  setBounds: (bounds: { x: number; y: number; width: number; height: number; visible: boolean }) => Promise<void>;
  captureEvidence: (note?: string) => Promise<BrowserReviewEvidence>;
  onState?: (listener: (state: WorkspaceBrowserState) => void) => () => void;
}

export function isPreviewLoopback(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}

export function previewUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}
