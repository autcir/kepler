// The yoji Agent chats you cleared from the chips under the Agents composers (AgentButton.tsx). Kept in this Mac's
// localStorage only, like the panel's tabs (agentTabs.ts): clearing takes a chat's chip out of the row and nothing else,
// so the chat stays in History and the Agents list. Opening a cleared chat in the panel brings its chip back. A cleared
// chip's slot stays empty rather than filling with an older chat, so Clear all empties the row.
import { useSyncExternalStore } from 'react';
import { getAgentChat, subscribeAgentChat } from '../../shared/agentClient';

const KEY = 'yoji.agentChipsCleared';
/** How many cleared chats are remembered, the latest kept: older ones left the row long ago. */
export const KEEP_CLEARED = 100;

let cleared: readonly string[] | null = null;
const listeners = new Set<() => void>();

function write(next: readonly string[]): void {
  cleared = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  for (const l of listeners) l();
}

export function clearedChips(): readonly string[] {
  if (cleared) return cleared;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return (cleared = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-KEEP_CLEARED) : []);
  } catch {
    return (cleared = []);
  }
}

/** Takes these chats' chips out of the row. */
export function clearChips(ids: readonly string[]): void {
  const s = clearedChips();
  write([...s.filter((id) => !ids.includes(id)), ...ids].slice(-KEEP_CLEARED));
}

/** Puts these chats' chips back. */
export function restoreChips(ids: readonly string[]): void {
  const s = clearedChips();
  if (s.some((id) => ids.includes(id))) write(s.filter((id) => !ids.includes(id)));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useClearedChips = (): readonly string[] => useSyncExternalStore(subscribe, clearedChips, clearedChips);

/** Brings back the chip of every cleared chat the panel opens. Mount once; returns the stop. */
export function trackAgentChips(): () => void {
  return subscribeAgentChat(() => {
    const id = getAgentChat();
    if (id) restoreChips([id]);
  });
}

/** Forgets the in-memory copy so the next read comes from localStorage again (tests). */
export function reloadAgentChips(): void {
  cleared = null;
}
