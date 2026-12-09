// The app's current link window (@shared/fileLinks), shared by every screen. It advances when the clock crosses a
// window boundary, checked at least once a minute so a Mac that slept or a phone that was in the background catches up
// at once, and when the app comes back to the foreground. A media element that fails to load asks for fresh links
// (refreshLinks), which moves the window on by one so the inbox queries sign again and open threads read again.
import { useSyncExternalStore } from 'react';
import { LINK_WINDOW_MS, linkHour } from './fileLinks';
import { subscribeAppVisible } from './visibility';

/** The longest the window goes unchecked: a timer that slept through a boundary still catches up within this. */
const CHECK_MS = 60_000;
/** The least time between two asks for fresh links, so a picture that can't load never loops. */
export const RETRY_GAP_MS = 60_000;

let current = linkHour(Date.now());
let retriedAt = -Infinity;
let timer: ReturnType<typeof setTimeout> | null = null;
let offVisible: (() => void) | null = null;
const listeners = new Set<() => void>();

const emit = () => {
  for (const l of [...listeners]) l();
};

/** Catches the window up with the clock; it never goes back, so every value is a fresh query. */
function advance(): void {
  const hour = linkHour(Date.now());
  if (hour <= current) return;
  current = hour;
  emit();
}

function schedule(): void {
  if (timer) clearTimeout(timer);
  const now = Date.now();
  const next = (linkHour(now) + 1) * LINK_WINDOW_MS - now;
  timer = setTimeout(() => {
    timer = null;
    advance();
    if (listeners.size) schedule();
  }, Math.max(0, Math.min(next, CHECK_MS)));
}

/** The window to send now. */
export function currentLinkWindow(): number {
  const hour = linkHour(Date.now());
  if (hour > current) current = hour;
  return current;
}

/**
 * A signed picture or video failed to load: moves the window on so the inbox queries sign afresh and open threads read
 * again. At most once a RETRY_GAP_MS; false when this ask was dropped for that.
 */
export function refreshLinks(): boolean {
  const now = Date.now();
  if (now - retriedAt < RETRY_GAP_MS) return false;
  retriedAt = now;
  current = Math.max(current, linkHour(now)) + 1;
  emit();
  return true;
}

export function subscribeLinkWindow(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    schedule();
    offVisible = subscribeAppVisible(advance);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    if (timer) clearTimeout(timer);
    timer = null;
    offVisible?.();
    offVisible = null;
  };
}

/** The current link window, re-rendering when it moves on. */
export const useLinkWindow = (): number => useSyncExternalStore(subscribeLinkWindow, currentLinkWindow, currentLinkWindow);
