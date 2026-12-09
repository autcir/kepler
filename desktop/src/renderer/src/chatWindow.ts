// Long chats draw a window of their messages rather than all of them: the newest on open (or the ones around where you
// left it), more above as you scroll up and more below as you scroll back down, at most WINDOW_MAX at a time. The
// message at the top of the view stays where it is while the window moves, so scrolling never jumps.
import { useEffect, useLayoutEffect, useReducer, useRef, type RefObject } from 'react';

/** Messages drawn when a chat opens: a couple of screens. */
export const WINDOW_OPEN = 40;
/** Messages added at a time as you near the window's top or bottom. */
export const WINDOW_STEP = 20;
/** The most messages drawn at once; reaching it drops those at the far end. */
export const WINDOW_MAX = 160;

/** The messages drawn, by key: from `first` through `last`, or through whatever is newest while `last` is null. */
export interface ChatWindow { first: string; last: string | null }

/** Where window `w` sits in `keys`: messages start to end - 1. An edge whose message has gone falls back to the newest. */
export function windowSpan(w: ChatWindow | null, keys: readonly string[]): { start: number; end: number } {
  const last = w?.last ? keys.indexOf(w.last) : -1, end = last < 0 ? keys.length : last + 1;
  const first = w ? keys.indexOf(w.first) : -1;
  return { start: first < 0 || first >= end ? Math.max(0, end - WINDOW_OPEN) : first, end };
}

const windowOf = (keys: readonly string[], start: number, end: number): ChatWindow | null => (keys.length ? { first: keys[start]!, last: end >= keys.length ? null : keys[end - 1]! } : null);

/** The newest messages, or those around `keep` (where you left the chat, or a message asked for) when it's further up. */
export function windowAt(keys: readonly string[], keep?: string | null): ChatWindow | null {
  const i = keep ? keys.indexOf(keep) : -1, tail = Math.max(0, keys.length - WINDOW_OPEN);
  const start = i < 0 ? tail : Math.min(tail, Math.max(0, i - WINDOW_OPEN / 2));
  return windowOf(keys, start, Math.min(keys.length, start + WINDOW_OPEN));
}

/** WINDOW_STEP more messages above, dropping the lowest past WINDOW_MAX. */
export function windowUp(w: ChatWindow | null, keys: readonly string[]): ChatWindow | null {
  const { start, end } = windowSpan(w, keys), up = Math.max(0, start - WINDOW_STEP);
  return windowOf(keys, up, Math.min(end, up + WINDOW_MAX));
}

/** WINDOW_STEP more messages below, dropping the highest past WINDOW_MAX. */
export function windowDown(w: ChatWindow | null, keys: readonly string[]): ChatWindow | null {
  const { start, end } = windowSpan(w, keys), down = Math.min(keys.length, end + WINDOW_STEP);
  return windowOf(keys, Math.max(start, down - WINDOW_MAX), down);
}

export interface ChatWindowView {
  /** Draw messages start to end - 1 of the keys passed in. */
  start: number;
  end: number;
  /** Whether there are messages above or below that aren't drawn. */
  above: () => boolean;
  below: () => boolean;
  /** Scrolls to the newest message, bringing the newest back into the window first when they aren't drawn. */
  toEnd: () => void;
}

/** The first message in list `el` still showing at the top of its view, and how far below that top it sits. */
function topRow(el: HTMLElement): { key: string; offset: number } | null {
  const top = el.getBoundingClientRect().top;
  let row: HTMLElement | null = null;
  for (const r of el.querySelectorAll<HTMLElement>('[data-place]')) {
    row = r;
    if (r.getBoundingClientRect().bottom > top) break;
  }
  return row ? { key: row.dataset.place!, offset: row.getBoundingClientRect().top - top } : null;
}

/**
 * Windows the messages `keys` (oldest first) of the chat in scrolling list `doc`, whose rows carry data-place. `keep` is
 * a message that must be drawn: where chatPlace is about to put the chat back, or one an In flight row asked for.
 */
export function useChatWindow(doc: RefObject<HTMLElement | null>, keys: readonly string[], keep?: string | null): ChatWindowView {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const s = useRef({ win: null as ChatWindow | null, keys, anchor: null as { key: string; offset: number } | null, moving: false, end: false, count: 0, top: '' }).current;
  s.keys = keys;
  if (!s.win) s.win = windowAt(keys, keep);
  let span = windowSpan(s.win, keys);
  const kept = keep ? keys.indexOf(keep) : -1;
  if (kept >= 0 && (kept < span.start || kept >= span.end)) {
    s.win = windowAt(keys, keep);
    span = windowSpan(s.win, keys);
  }
  const { end: ending, anchor } = s;
  const move = (to: typeof windowUp) => {
    const el = doc.current;
    s.anchor = el && topRow(el);
    s.win = to(s.win, s.keys);
    s.moving = true;
    redraw();
  };
  const edges = () => {
    const el = doc.current;
    if (!el || s.moving) return;
    const { start, end } = windowSpan(s.win, s.keys), near = el.clientHeight;
    if (start > 0 && el.scrollTop < near) move(windowUp);
    else if (end < s.keys.length && el.scrollHeight - el.scrollTop - el.clientHeight < near) move(windowDown);
  };
  useLayoutEffect(() => {
    const el = doc.current, grew = s.top !== '' && (keys.length !== s.count || keys[0] !== s.top);
    s.moving = false;
    s.count = keys.length;
    s.top = keys[0] ?? '';
    if (!el) return;
    if (ending) el.scrollTop = el.scrollHeight;
    else if (anchor) {
      const row = el.querySelector<HTMLElement>(`[data-place="${CSS.escape(anchor.key)}"]`);
      if (row) el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - anchor.offset;
    }
    if (ending) s.end = false;
    if (anchor === s.anchor) s.anchor = null;
    if (grew) edges();
  });
  useEffect(() => {
    const el = doc.current;
    el?.addEventListener('scroll', edges, { passive: true });
    return () => el?.removeEventListener('scroll', edges);
  }, []);
  return {
    ...span,
    above: () => windowSpan(s.win, s.keys).start > 0,
    below: () => windowSpan(s.win, s.keys).end < s.keys.length,
    toEnd: () => {
      const el = doc.current, { start, end } = windowSpan(s.win, s.keys);
      if (end >= s.keys.length && end - start <= WINDOW_MAX) return el?.scrollTo({ top: el.scrollHeight });
      s.win = windowAt(s.keys);
      s.end = true;
      redraw();
    },
  };
}
