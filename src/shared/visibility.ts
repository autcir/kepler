let appVisible = true;
const listeners = new Set<(visible: boolean) => void>();

export function setAppVisible(visible: boolean): void {
  if (appVisible === visible) return;
  appVisible = visible;
  for (const listener of listeners) {
    try {
      listener(visible);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function isAppVisible(): boolean {
  return appVisible;
}

export function onAppVisibilityChange(listener: (visible: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
