// Whether this app is on screen: the Mac window shown, or the phone app in the foreground. Each app reports it
// (the Mac from document visibility, the phone from AppState) and the polling loops pause while it's false;
// live queries, push and the server's crons cover what changes meanwhile.
import { useSyncExternalStore } from 'react';

let visible = true;
const listeners = new Set<() => void>();

export function setAppVisible(next: boolean): void {
  if (next === visible) return;
  visible = next;
  for (const l of listeners) l();
}

export const isAppVisible = (): boolean => visible;

export function subscribeAppVisible(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useAppVisible = (): boolean => useSyncExternalStore(subscribeAppVisible, isAppVisible, isAppVisible);
