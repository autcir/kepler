let appVisible = typeof document === 'undefined' ? true : document.visibilityState === 'visible';
const listeners = new Set<(visible: boolean) => void>();

export function isAppVisible(): boolean {
  return appVisible;
}

export function setAppVisible(visible: boolean): void {
  if (appVisible === visible) return;
  appVisible = visible;
  for (const listener of listeners) {
    try {
      listener(visible);
    } catch {
      // Ignore listener errors
    }
  }
}

export function onAppVisible(listener: (visible: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
