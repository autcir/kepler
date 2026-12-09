// Where a chat list sits while it updates. It follows the newest message only while you're at the bottom (or just
// sent one); once you scroll up to read, refreshes, new rows, agent messages and the Working line leave you where you
// are, and a "Jump to latest" pill counts what arrived meanwhile.
import { t } from './i18n';

/** How close to the bottom still counts as at the bottom. */
export const NEAR_BOTTOM = 80;

/** Whether a list scrolled to `offset` shows its last NEAR_BOTTOM pixels. */
export const nearBottom = (content: number, offset: number, view: number): boolean => content - offset - view <= NEAR_BOTTOM;

/** `pinned` follows the newest message; `known` is every message seen so far, and `unseen` counts those that arrived while you were scrolled up. */
export interface ChatFollow { pinned: boolean; known: ReadonlySet<string>; unseen: number }

export const startFollow = (ids: readonly string[] = []): ChatFollow => ({ pinned: true, known: new Set(ids), unseen: 0 });

/** You scrolled: near the bottom follows again and clears the count; anywhere else holds your place. */
export const followScrolled = (f: ChatFollow, near: boolean): ChatFollow =>
  near ? (f.pinned && !f.unseen ? f : { ...f, pinned: true, unseen: 0 }) : f.pinned ? { ...f, pinned: false } : f;

/** How far past the end a list may rest before a pinned one is put back: half a point of rounding. */
const AT_END = 0.5;

/**
 * The list moved and now rests `gap` points above its end. A scroll you made (a drag, its glide, a tap on the
 * status bar) follows within NEAR_BOTTOM of the end and holds anywhere else. Any other move (the keyboard, an inset,
 * the composer, the list's own scroll) never unpins it, and sends a pinned list it left even a few points short of
 * the end back there, so the newest line never rests under the composer.
 */
export function followMoved(f: ChatFollow, gap: number, byYou: boolean): { follow: ChatFollow; toEnd: boolean } {
  if (byYou) return { follow: followScrolled(f, gap <= NEAR_BOTTOM), toEnd: false };
  return { follow: f, toEnd: f.pinned && gap > AT_END };
}

/**
 * The list's content changed size while you're scrolled up. If its end is now within NEAR_BOTTOM of the bottom of the
 * view, what arrived is on screen: the list follows again and nothing counts as unseen. It never unpins.
 */
export const followSized = (f: ChatFollow, gap: number): ChatFollow => (f.pinned || gap > NEAR_BOTTOM ? f : followScrolled(f, true));

/** How long after the list moves on its own a tap on a card's choice is ignored, so a shift never sends the choice that moved under your finger. */
export const TAP_GUARD_MS = 300;

/** Whether a tap at `now` counts, the list having last moved on its own at `movedAt`. */
export const tapCounts = (now: number, movedAt: number): boolean => now - movedAt >= TAP_GUARD_MS;

/** You sent a message or tapped Jump to latest: back to the newest. */
export const followRejoin = (f: ChatFollow): ChatFollow => ({ ...f, pinned: true, unseen: 0 });

/**
 * The list now holds `ids` (a refresh, a new row, an agent message). A following list goes to the end; one you've
 * scrolled up stays put and counts the messages it hadn't seen.
 */
export function followArrived(f: ChatFollow, ids: readonly string[]): { follow: ChatFollow; toEnd: boolean } {
  const fresh = ids.filter((id) => !f.known.has(id)).length;
  if (!fresh) return { follow: f, toEnd: f.pinned };
  const known = new Set([...f.known, ...ids]);
  return f.pinned ? { follow: { pinned: true, known, unseen: 0 }, toEnd: true } : { follow: { pinned: false, known, unseen: f.unseen + fresh }, toEnd: false };
}

/** The pill's words: "Jump to latest", or "3 new · Jump to latest". */
export const jumpLabel = (unseen: number): string => (unseen ? t('agents.status.jumpNew', { count: unseen }) : t('agents.status.jump'));

/**
 * Where you left a chat: at its end, following what arrives, or scrolled up with message `key` sitting `offset` points
 * below the top of the view. It names a message rather than a scroll offset, so the place still holds when the chat
 * loads, measures or grows differently the next time it opens.
 */
export type ChatPlace = { end: true } | { end: false; key: string; offset: number };

/** A message in a list: its key, and its top and bottom in the list's scrolled content. */
export interface PlaceRow { key: string; top: number; bottom: number }

/** The place of a list scrolled to `top`: its end while it follows, else the first message still showing at the top of the view. */
export function placeOf(rows: readonly PlaceRow[], top: number, pinned: boolean): ChatPlace {
  const row = pinned ? undefined : rows.find((r) => r.bottom > top);
  return row ? { end: false, key: row.key, offset: row.top - top } : { end: true };
}

/** Where to scroll a list `content` tall in a `view`-tall window to put it back at `place`. A message that's gone puts it at the end. */
export function placeTop(place: ChatPlace, rows: readonly PlaceRow[], content: number, view: number): number {
  const end = Math.max(0, content - view);
  if (place.end) return end;
  const row = rows.find((r) => r.key === place.key);
  return row ? Math.min(end, Math.max(0, row.top - place.offset)) : end;
}

/** Each chat's place, kept for the session. A chat you've never opened is at its end. */
export function chatPlaces(): { get: (chat: string) => ChatPlace; set: (chat: string, place: ChatPlace) => void } {
  const places = new Map<string, ChatPlace>();
  return { get: (chat) => places.get(chat) ?? { end: true }, set: (chat, place) => void places.set(chat, place) };
}
