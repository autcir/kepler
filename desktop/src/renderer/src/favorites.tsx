// Your favorite agent conversations (shared/favorites.ts): this Mac's copy in localStorage, kept in step with the prefs
// row in Convex so they survive a reinstall and follow you to another Mac. Add and remove from a conversation's
// right-click menu; the sidebar's Favorites section (FavoritesNav.tsx) draws them and reorders them by drag.
import { useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { FAVORITES_PREF, MAX_FAVORITES, favoriteKind, movedFavorite, parseFavorites, withFavorite, withoutFavorite } from '../../shared/favorites';
import { getIntegrationsSource, useSharedPrefFrom } from '../../shared/integrations';
import { setAgentChat } from '../../shared/agentClient';
import { useIntegrationsSource } from './integrationsData';
import { setUI, toast } from './store';
import { openTab } from './Tabs';
import type { Action } from './Inbox';
import { t } from '../../shared/i18n';

const KEY = 'yoji.favorites';

let list: readonly string[] | null = null;
/** Saves to Convex still on their way: while any is, what the backend says is older than what's here, so it's ignored. */
let saving = 0;
const listeners = new Set<() => void>();

export function favorites(): readonly string[] {
  if (list) return list;
  try {
    return (list = parseFavorites(localStorage.getItem(KEY)));
  } catch {
    return (list = []);
  }
}

function write(next: readonly string[], save: boolean): void {
  if (next === favorites()) return;
  list = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  for (const l of listeners) l();
  const source = save ? getIntegrationsSource() : null;
  if (!source) return;
  saving++;
  void source.setPref(FAVORITES_PREF, JSON.stringify(next)).catch(() => undefined).finally(() => saving--);
}

export function addFavorite(key: string): void {
  const s = favorites();
  if (s.length >= MAX_FAVORITES && !s.includes(key)) return void toast(t('shell.fav.full', { count: MAX_FAVORITES }), false, 'info');
  write(withFavorite(s, key), true);
}

export const removeFavorite = (key: string): void => write(withoutFavorite(favorites(), key), true);
export const moveFavorite = (key: string, before: string | null): void => write(movedFavorite(favorites(), key, before), true);

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useFavorites = (): readonly string[] => useSyncExternalStore(subscribe, favorites, favorites);

/**
 * Keeps this Mac's favorites and the prefs row in step (mount once, in App): a list only this Mac has fills the row in
 * once, and after that the row wins, so a change made on another Mac shows here.
 */
export function useFavoritesSync(): void {
  const local = JSON.stringify(useFavorites());
  useSharedPrefFrom(useIntegrationsSource(), FAVORITES_PREF, local, (value) => {
    if (!saving) write(parseFavorites(value), false);
  });
}

/** Opens a favorite on its own: a yoji Agent chat in its ⌘J panel, any other conversation as a page of its own. */
export function openFavorite(key: string): void {
  const kind = favoriteKind(key);
  if (!kind) return;
  if (kind === 'yoji') {
    setAgentChat(key.slice(5));
    return setUI({ agent: true, agentMin: false });
  }
  openTab({ kind: 'chat', id: key });
}

/** The Favorites menu item's glyph: a window with its sidebar, since a favorite is a conversation kept in the sidebar. */
export const favoriteIcon: ReactElement = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="1.8" y="2.3" width="10.4" height="9.4" rx="1.6" />
    <path d="M5.4 2.3v9.4M3.2 4.8h.8M3.2 6.8h.8" />
  </svg>
);

/** "Add to Favorites", or "Remove from Favorites" for one that already is, for a conversation's right-click menu. */
export function favoriteAction(key: string, list: readonly string[] = favorites(), icon: ReactNode = favoriteIcon): Action {
  return list.includes(key)
    ? { label: t('shell.fav.remove'), icon, keys: [], run: () => removeFavorite(key) }
    : { label: t('shell.fav.add'), icon, keys: [], run: () => addFavorite(key) };
}

/** Forgets the in-memory copy so the next read comes from localStorage again (tests). */
export function reloadFavorites(): void {
  list = null;
  saving = 0;
}
