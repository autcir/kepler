import { useSyncExternalStore } from 'react';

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

/** Re-renders a component when the app goes on or off screen. */
export function useAppVisible(): boolean {
  return useSyncExternalStore(subscribeAppVisible, isAppVisible, isAppVisible);
}

/** The subscription form useAppVisible needs; onAppVisible passes a boolean instead. */
export function subscribeAppVisible(listener: () => void): () => void {
  const wrapped = () => listener();
  return onAppVisible(wrapped);
}

