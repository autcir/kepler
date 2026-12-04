let visible = true;
const listeners = new Set<(v: boolean) => void>();

export function isAppVisible(): boolean {
  return visible;
}

export function setAppVisible(next: boolean): void {
  if (visible === next) return;
  visible = next;
  for (const listener of listeners) {
    listener(visible);
  }
}

export function onAppVisible(listener: (v: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
