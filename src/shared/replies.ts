// Your Slack replies and Asana comments on their way, kept here rather than in the reply box: a reply still going,
// one whose outcome isn't known yet, or one that failed with Retry and Edit is drawn where you left it when you come
// back to its thread, on both apps. Agent replies have the server's outbox, and Captain messages captainSends.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { integrationError, sendUnconfirmed, sentCopies, UNCONFIRMED_SEND, UNCONFIRMED_WAIT_MS, type ThreadMessage } from './integrations';
import { LANDING_WAIT_MS, type OutgoingMessage } from './outbox';
import { useAppVisible } from './visibility';

/**
 * A reply as its thread draws it. sending: on its way. landing: the far side has it, and it stays drawn until the
 * conversation shows its copy (at most LANDING_WAIT_MS on screen). held: the connection dropped mid-way, so it's drawn as
 * sending until the conversation shows it, and fails after UNCONFIRMED_WAIT_MS on screen. failed: Retry and Edit.
 * `before` is how many of your messages read its text when it went, so a landed copy is one more than that.
 */
export interface ReplySend { key: string; itemId: string; drawn: ThreadMessage; body: string; before: number; state: 'sending' | 'landing' | 'held' | 'failed'; error?: string; since: number }

/** What the app does when a reply settles (a haptic). It can run after the thread has closed. */
export interface ReplyOutcome { sent?: () => void; failed?: () => void }

/** What the open thread does with a reply that went: put a quick Slack reply's posted copy in place of the drawn one, or take the thread the send read back. */
export interface ReplyThread { posted(posted: ThreadMessage, drawn: ThreadMessage, key: string): void; sent(thread: ThreadMessage[], key: string): void }

/** What a reply needs to go again (`run`), and what Edit puts back in the box (`parts`, whatever that app's box keeps). */
interface Going { run: () => Promise<ThreadMessage[] | null>; parts: unknown; quick: boolean; outcome: ReplyOutcome }

const replies = new Map<string, readonly ReplySend[]>();
const going = new Map<string, Going>();
const threads = new Map<string, ReplyThread>();
const restores = new Map<string, unknown>();
const listeners = new Set<() => void>();
const none: readonly ReplySend[] = [];
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The replies an item's thread draws, oldest first. */
export const repliesOf = (itemId: string): readonly ReplySend[] => replies.get(itemId) ?? none;

function setReplies(itemId: string, change: (list: readonly ReplySend[]) => readonly ReplySend[]): void {
  const cur = repliesOf(itemId), next = change(cur);
  if (next === cur) return;
  if (next.length) replies.set(itemId, next);
  else replies.delete(itemId);
  emit();
}

const patch = (itemId: string, key: string, p: Partial<ReplySend>) => setReplies(itemId, (list) => list.map((r) => (r.key === key ? { ...r, ...p } : r)));
function drop(itemId: string, key: string): void {
  going.delete(key);
  setReplies(itemId, (list) => (list.some((r) => r.key === key) ? list.filter((r) => r.key !== key) : list));
}

/** Draws a reply in its thread at once and sends it with `run`; `parts` is what Edit gives back to the box. */
export function sendReply(row: Omit<ReplySend, 'state' | 'since'>, parts: unknown, run: () => Promise<ThreadMessage[] | null>, quick: boolean, outcome: ReplyOutcome = {}): Promise<void> {
  going.set(row.key, { run, parts, quick, outcome });
  setReplies(row.itemId, (list) => [...list.filter((r) => r.key !== row.key), { ...row, state: 'sending', since: Date.now() }]);
  return deliverReply(row.itemId, row.key);
}

/** Sends a drawn reply, or sends it again (Retry). */
export async function deliverReply(itemId: string, key: string): Promise<void> {
  const g = going.get(key);
  if (!g) return;
  patch(itemId, key, { state: 'sending', error: undefined, since: Date.now() });
  try {
    const thread = await g.run();
    g.outcome.sent?.();
    const drawn = repliesOf(itemId).find((r) => r.key === key)?.drawn, open = threads.get(itemId);
    if (open && drawn && g.quick && thread?.[0]) {
      open.posted(thread[0], drawn, key);
      return drop(itemId, key);
    }
    if (open && thread?.length) {
      open.sent(thread, key);
      return drop(itemId, key);
    }
    going.delete(key);
    patch(itemId, key, { state: 'landing', since: Date.now() });
  } catch (e) {
    g.outcome.failed?.();
    patch(itemId, key, sendUnconfirmed(e) ? { state: 'held', since: Date.now() } : { state: 'failed', error: integrationError(e) });
  }
}

/** Edit on a failed reply: it leaves the thread, and its parts wait for the box (useReplyRestore). */
export function editReply(itemId: string, key: string): void {
  const g = going.get(key);
  drop(itemId, key);
  if (!g) return;
  restores.set(itemId, g.parts);
  emit();
}

/** A reply Edit took back for this item's box, until takeReplyRestore hands it over. */
export function useReplyRestore(itemId: string): unknown {
  const read = () => restores.get(itemId);
  return useSyncExternalStore(subscribe, read, read);
}

export function takeReplyRestore(itemId: string): unknown {
  const parts = restores.get(itemId);
  if (parts === undefined) return undefined;
  restores.delete(itemId);
  emit();
  return parts;
}

/** A reply as its thread draws it, with Retry and Edit while it's failed; `connected` false shows one going as waiting for the connection. */
export function outgoing(r: ReplySend, connected = true): OutgoingMessage {
  if (r.state === 'failed') return { ...r.drawn, send: { state: 'failed', ...(r.error ? { error: r.error } : {}), retry: () => void deliverReply(r.itemId, r.key), edit: () => editReply(r.itemId, r.key) } };
  return { ...r.drawn, send: { state: r.state === 'landing' ? 'sent' : connected ? 'sending' : 'waiting' } };
}

/**
 * An item's replies on their way, for its thread to draw after what it shows, settled against `mine` (your messages
 * the conversation shows): one that landed goes, a held one fails after UNCONFIRMED_WAIT_MS on screen, and one the far
 * side took goes after LANDING_WAIT_MS on screen even if the conversation never shows it. Time in the background doesn't
 * count, since the conversation can't refresh then. `thread` takes the copy a send brings back while the thread is open.
 */
export function useReplies(itemId: string, mine: readonly string[], thread?: ReplyThread): readonly ReplySend[] {
  const read = () => repliesOf(itemId);
  const list = useSyncExternalStore(subscribe, read, read);
  const on = useRef(thread);
  useEffect(() => {
    on.current = thread;
  });
  useEffect(() => {
    const open: ReplyThread = { posted: (...a) => on.current?.posted(...a), sent: (...a) => on.current?.sent(...a) };
    threads.set(itemId, open);
    return () => {
      if (threads.get(itemId) === open) threads.delete(itemId);
    };
  }, [itemId]);
  const visible = useAppVisible();
  const [shownAt, setShownAt] = useState(() => Date.now());
  useEffect(() => {
    if (visible) setShownAt(Date.now());
  }, [visible]);
  useEffect(() => {
    const waiting = list.filter((r) => r.state === 'held' || r.state === 'landing');
    const landed = waiting.filter((r) => sentCopies(mine, r.body) > r.before);
    landed.forEach((r) => drop(itemId, r.key));
    const left = waiting.filter((r) => !landed.includes(r));
    if (!visible || !left.length) return;
    const due = (r: ReplySend) => Math.max(r.since, shownAt) + (r.state === 'held' ? UNCONFIRMED_WAIT_MS : LANDING_WAIT_MS);
    const t = setTimeout(() => {
      for (const r of left) {
        if (due(r) > Date.now()) continue;
        if (r.state === 'held') patch(itemId, r.key, { state: 'failed', error: UNCONFIRMED_SEND });
        else drop(itemId, r.key);
      }
    }, Math.max(0, Math.min(...left.map(due)) - Date.now()));
    return () => clearTimeout(t);
  }, [list, mine.join('\n'), visible, shownAt]);
  return list.filter((r) => !((r.state === 'held' || r.state === 'landing') && sentCopies(mine, r.body) > r.before));
}
