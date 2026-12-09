// yoji Agent's open chats on this Mac: the tabs across the ⌘J panel, and which replies you've seen. Kept in this Mac's
// localStorage only; the phone has neither. A chat joins the tabs when it opens in the panel. New chat is a tab too
// (NEW_TAB) whenever another tab is open, so it stays when you go back to an earlier chat, and the question you send
// from it turns it into that chat's tab in the same place. Closing a tab only closes the tab: the chat stays in
// History. The rules are in docs/agent-tabs.md. Whether a chat is working, and when its last reply landed, come from
// agent:chats.
import { useSyncExternalStore } from 'react';
import { getAgentChat, setAgentChat, subscribeAgentChat } from '../../shared/agentClient';
import { agentOutbox, subscribeAgentOutbox } from '../../shared/agentOutbox';

/** At most this many chat tabs (New chat doesn't count): opening another closes the oldest one you aren't in. */
export const MAX_TABS = 5;
/** New chat's tab in `tabs`: at most one, standing for the chat the panel shows when it shows none (null). */
export const NEW_TAB = 'new';
/** The tab for a chat the panel shows: its id, or NEW_TAB for a new chat. */
export const tabOf = (chat: string | null): string => chat ?? NEW_TAB;
const KEY = 'yoji.agentTabs';

/** What agent:chats says about a chat (both absent before that query had them). */
export interface ChatState { working?: boolean; repliedAt?: number }
/** A chat's mark: the agent is still working in it, or it has a reply you haven't seen. */
export type ChatMark = 'working' | 'unread' | null;

/**
 * `tabs`: the open chats, in the order they opened. `seen`: the newest reply you saw in each chat. `since`: when this
 * Mac started keeping track, so replies from before then don't all read as new.
 */
export interface AgentTabs { tabs: string[]; seen: Record<string, number>; since: number }

/** The tabs with `id` open: added at the end, and past MAX_TABS the oldest chat tab closed that is neither `id` nor the one you're in. */
export function withTab(tabs: readonly string[], id: string, open: string = id): string[] {
  if (tabs.includes(id)) return [...tabs];
  const next = [...tabs, id];
  while (next.filter((t) => t !== NEW_TAB).length > MAX_TABS) next.splice(next.findIndex((t) => t !== id && t !== open && t !== NEW_TAB), 1);
  return next;
}

/** The tabs once a question sent from New chat started `chat`: New chat's tab becomes that chat's, in its place. */
export function withStarted(tabs: readonly string[], chat: string, open: string): string[] {
  const i = tabs.indexOf(NEW_TAB);
  if (i < 0) return withTab(tabs, chat, open);
  if (tabs.includes(chat)) return tabs.filter((t) => t !== NEW_TAB);
  return tabs.map((t, j) => (j === i ? chat : t));
}

/** The tabs once `id` closes, and the chat to show: the same one, or for the open tab its right neighbour, else its left, else a new chat. */
export function afterClose(tabs: readonly string[], id: string, open: string | null): { tabs: string[]; open: string | null } {
  const rest = tabs.filter((t) => t !== id);
  if (open !== id) return { tabs: rest, open };
  const i = tabs.indexOf(id);
  return { tabs: rest, open: tabs[i + 1] ?? tabs[i - 1] ?? null };
}

/** A chat's mark. One on screen (`shown`) is never unread: you're looking at it. */
export function chatMark(id: string, chat: ChatState | undefined, state: Pick<AgentTabs, 'seen' | 'since'>, shown: boolean): ChatMark {
  if (chat?.working) return 'working';
  if (shown || !chat?.repliedAt) return null;
  return chat.repliedAt > (state.seen[id] ?? state.since) ? 'unread' : null;
}

const str = (v: unknown): v is string => typeof v === 'string';
let state: AgentTabs | null = null;
const listeners = new Set<() => void>();

function write(next: AgentTabs): void {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  for (const l of listeners) l();
}

export function agentTabs(): AgentTabs {
  if (state) return state;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<AgentTabs> | null;
    if (v && Array.isArray(v.tabs) && typeof v.since === 'number') {
      const seen = Object.fromEntries(Object.entries(v.seen ?? {}).filter((e): e is [string, number] => typeof e[1] === 'number'));
      return (state = { tabs: v.tabs.filter(str).slice(-MAX_TABS), seen, since: v.since });
    }
  } catch {}
  write({ tabs: [], seen: {}, since: Date.now() });
  return state!;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useAgentTabs = (): AgentTabs => useSyncExternalStore(subscribe, agentTabs, agentTabs);

/** Opens the chat the panel now shows as a tab. A new chat (null) is a tab only beside others: alone it needs none. */
function openShown(): void {
  const s = agentTabs(), id = tabOf(getAgentChat());
  if (s.tabs.includes(id) || (id === NEW_TAB && !s.tabs.length)) return;
  write({ ...s, tabs: withTab(s.tabs, id) });
}

/** Closes a tab (a chat stays in History; null is New chat's); closing the one you're in shows its neighbour, or a new chat. */
export function closeTab(id: string | null): void {
  const s = agentTabs(), r = afterClose(s.tabs, tabOf(id), tabOf(getAgentChat()));
  if (r.tabs.length !== s.tabs.length) write({ ...s, tabs: r.tabs });
  const open = r.open === NEW_TAB ? null : r.open;
  if (open !== getAgentChat()) setAgentChat(open);
}

/** You saw the reply that landed at `at` in this chat. */
export function markSeen(id: string, at: number): void {
  const s = agentTabs();
  if ((s.seen[id] ?? 0) < at) write({ ...s, seen: { ...s.seen, [id]: at } });
}

/**
 * Opens a tab for every chat the panel shows, New chat included, and turns New chat's tab into the chat a question
 * sent from it starts, even if you've moved on. Mount once; returns the stop.
 */
export function trackAgentTabs(): () => void {
  const started = new Set<string>();
  const onOutbox = () => {
    for (const x of agentOutbox()) {
      if (x.kind !== 'send' || x.chat !== null || !x.sent || started.has(x.id)) continue;
      started.add(x.id);
      const s = agentTabs(), tabs = withStarted(s.tabs, x.sent.chat, tabOf(getAgentChat()));
      if (tabs.join() !== s.tabs.join()) write({ ...s, tabs });
    }
  };
  const onChat = openShown;
  onChat();
  onOutbox();
  const offs = [subscribeAgentChat(onChat), subscribeAgentOutbox(onOutbox)];
  return () => offs.forEach((off) => off());
}

/** Forgets the in-memory copy so the next read comes from localStorage again (tests). */
export function reloadAgentTabs(): void {
  state = null;
}
