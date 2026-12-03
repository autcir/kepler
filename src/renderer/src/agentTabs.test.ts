// @vitest-environment jsdom
// yoji Agent's tabs on Mac: New chat keeps the chat you were in as a tab, × closes a tab and History keeps
// the chat, tabs, History rows and the minimized pills mark a chat that's working or has a reply you haven't seen, and
// each tab keeps its own unsent draft.
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentChat } from '../../shared/agentClient';

const data = vi.hoisted(() => ({ chats: [] as AgentChat[] }));
vi.mock('../../shared/agentClient', async (original) => ({
  ...(await original<typeof import('../../shared/agentClient')>()),
  useAgentChats: () => data.chats,
  useAgentMessages: () => [],
  useModelStatus: () => ({ active: { kind: 'anthropic', name: 'Anthropic', model: 'm' }, providers: [], house: null }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollTo ??= (() => undefined) as unknown as Element['scrollTo'];
});

const { getAgentChat, setAgentChat } = await import('../../shared/agentClient');
const { keepAgentSends, queueAgentSend } = await import('../../shared/agentOutbox');
const { agentDraftKey } = await import('../../shared/drafts');
const { drafts } = await import('./drafts');
const { setUI } = await import('./store');
const tabs = await import('./agentTabs');
const { AgentPanel, AgentPill, ChatTabs, History } = await import('./AgentPanel');

const SINCE = 1_000_000;
const chat = (id: string, title: string, extra: Partial<AgentChat> = {}): AgentChat => ({ _id: id, title, updatedAt: SINCE, working: false, ...extra }) as AgentChat;

let root: Root | null = null;
let stop: (() => void) | null = null;
const render = (el: ReactElement) => {
  root ??= createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root!.render(el));
};
const $ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const tabTitles = () => $('.ya-tab .t').map((x) => x.textContent);
const click = (el: Element | undefined) => act(() => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
const type = (box: HTMLTextAreaElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, value);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('yoji.agentTabs', JSON.stringify({ tabs: [], seen: {}, since: SINCE }));
  tabs.reloadAgentTabs();
  keepAgentSends(null);
  act(() => setAgentChat(null));
  data.chats = [];
  stop = tabs.trackAgentTabs();
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  stop?.();
  document.body.innerHTML = '';
  for (const k of Object.keys(drafts.snapshot())) drafts.clear(k);
  drafts.flush();
});

describe('yoji Agent tabs: the rules', () => {
  it('opens a tab at the end, and past five closes the oldest one you are not in', () => {
    expect(tabs.withTab(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
    expect(tabs.withTab(['a', 'b'], 'a')).toEqual(['a', 'b']);
    expect(tabs.withTab(['a', 'b', 'c', 'd', 'e'], 'f')).toEqual(['b', 'c', 'd', 'e', 'f']);
  });

  it('closing the tab you are in shows its right neighbour, else its left, else a new chat; another tab leaves you where you are', () => {
    expect(tabs.afterClose(['a', 'b', 'c'], 'b', 'b')).toEqual({ tabs: ['a', 'c'], open: 'c' });
    expect(tabs.afterClose(['a', 'b'], 'b', 'b')).toEqual({ tabs: ['a'], open: 'a' });
    expect(tabs.afterClose(['a'], 'a', 'a')).toEqual({ tabs: [], open: null });
    expect(tabs.afterClose(['a', 'b'], 'a', 'b')).toEqual({ tabs: ['b'], open: 'b' });
  });

  it('marks working first, then a reply newer than the last one you saw (or than when tracking began), never on screen', () => {
    const s = { seen: { b: 5_000 }, since: 2_000 };
    expect(tabs.chatMark('a', { working: true, repliedAt: 9_000 }, s, true)).toBe('working');
    expect(tabs.chatMark('a', { working: false, repliedAt: 3_000 }, s, false)).toBe('unread');
    expect(tabs.chatMark('a', { working: false, repliedAt: 1_000 }, s, false)).toBeNull();
    expect(tabs.chatMark('b', { working: false, repliedAt: 5_000 }, s, false)).toBeNull();
    expect(tabs.chatMark('b', { working: false, repliedAt: 6_000 }, s, false)).toBe('unread');
    expect(tabs.chatMark('b', { working: false, repliedAt: 6_000 }, s, true)).toBeNull();
    expect(tabs.chatMark('c', {}, s, false)).toBeNull();
  });

  it('keeps the tabs and what you saw on this Mac across a relaunch', () => {
    act(() => setAgentChat('a'));
    tabs.markSeen('a', 7_000);
    tabs.reloadAgentTabs();
    expect(tabs.agentTabs()).toEqual({ tabs: ['a'], seen: { a: 7_000 }, since: SINCE });
  });
});

describe('yoji Agent tabs in the panel', () => {
  it('New chat keeps the chat you were in as a tab, and a chat a new question starts joins the tabs even if you moved on', () => {
    data.chats = [chat('a', 'Summarize my inbox')];
    act(() => setAgentChat('a'));
    render(createElement(ChatTabs, { chats: data.chats, open: getAgentChat(), busy: false, title: null }));
    expect($('.ya-tabs')).toHaveLength(0);
    act(() => setAgentChat(null));
    render(createElement(ChatTabs, { chats: data.chats, open: getAgentChat(), busy: false, title: null }));
    expect(tabTitles()).toEqual(['Summarize my inbox', 'New chat']);
    expect($('.ya-tab.on .t')[0]!.textContent).toBe('New chat');
    click($('.ya-tab .go')[0]);
    expect(getAgentChat()).toBe('a');

    keepAgentSends({ read: () => JSON.stringify([{ kind: 'send', id: 'q1', chat: null, text: 'Plan Thursday', context: null, at: 1, sent: { chat: 'b', at: 2 } }]), write: () => undefined });
    act(() => {
      stop?.();
      stop = tabs.trackAgentTabs();
    });
    expect(tabs.agentTabs().tabs).toEqual(['a', 'b']);
    expect(getAgentChat()).toBe('a');
  });

  it('× closes a tab and opens its neighbour, and History still lists the chat', () => {
    data.chats = [chat('a', 'Summarize my inbox'), chat('b', 'Plan Thursday around the shoot'), chat('c', 'Move what’s due today')];
    for (const id of ['a', 'b', 'c']) act(() => setAgentChat(id));
    act(() => setAgentChat('b'));
    const draw = () => render(createElement('div', null, createElement(History, { conn: null, chats: data.chats, open: getAgentChat() }), createElement(ChatTabs, { chats: data.chats, open: getAgentChat(), busy: false, title: null })));
    draw();
    expect(tabTitles()).toEqual(['Summarize my inbox', 'Plan Thursday around the shoot', 'Move what’s due today']);
    click($('.ya-tab.on .x')[0]);
    draw();
    expect(getAgentChat()).toBe('c');
    expect(tabTitles()).toEqual(['Summarize my inbox', 'Move what’s due today']);
    click($('[aria-label="Chat history"]')[0]);
    expect($('.ya-hrow .t').map((x) => x.textContent)).toContain('Plan Thursday around the shoot');
  });

  it('marks a background tab working with a spinner and one with a new reply with a dot, and so does History', () => {
    data.chats = [chat('a', 'Summarize my inbox', { repliedAt: SINCE + 60_000 }), chat('b', 'Plan Thursday', { working: true }), chat('c', 'Old chat', { repliedAt: SINCE - 60_000 })];
    for (const id of ['a', 'b', 'c']) act(() => setAgentChat(id));
    act(() => setAgentChat(null));
    render(createElement('div', null, createElement(History, { conn: null, chats: data.chats, open: null }), createElement(ChatTabs, { chats: data.chats, open: null, busy: false, title: null })));
    const mark = (row: HTMLElement) => row.querySelector('.ya-mark')?.getAttribute('aria-label') ?? null;
    expect($('.ya-tab').map(mark)).toEqual(['New reply', 'Working', null, null]);
    expect($('.ya-tab.unread .t')[0]!.textContent).toBe('Summarize my inbox');
    click($('[aria-label="Chat history"]')[0]);
    expect($('.ya-hrow').map((r) => [r.querySelector('.t')!.textContent, mark(r)])).toEqual([['Summarize my inbox', 'New reply'], ['Plan Thursday', 'Working'], ['Old chat', null]]);
    act(() => tabs.markSeen('a', SINCE + 60_000));
    render(createElement(ChatTabs, { chats: data.chats, open: null, busy: false, title: null }));
    expect($('.ya-tab').map(mark)).toEqual([null, 'Working', null, null]);
  });

  it('minimized, each other open chat gets its own pill with its mark, and a click opens that chat', () => {
    data.chats = [chat('a', 'Summarize my inbox', { repliedAt: SINCE + 60_000 }), chat('b', 'Plan Thursday', { working: true }), chat('c', 'Move what’s due today')];
    for (const id of ['a', 'b', 'c']) act(() => setAgentChat(id));
    act(() => setUI({ agent: true, agentMin: true }));
    render(createElement(AgentPill));
    const pills = $('.ya-dock .ya-pillbar');
    expect(pills.map((p) => p.querySelector('.t')!.textContent)).toEqual(['Summarize my inbox', 'Plan Thursday', 'Move what’s due today']);
    expect(pills.map((p) => p.querySelector('.ya-mark')?.getAttribute('aria-label') ?? null)).toEqual(['New reply', 'Working', null]);
    expect(pills[2]!.querySelector('.ya-mk')).not.toBeNull();
    click(pills[0]);
    expect(getAgentChat()).toBe('a');
  });

  it('a lone chat minimizes to today’s single pill', () => {
    data.chats = [chat('a', 'Summarize my inbox')];
    act(() => setAgentChat('a'));
    render(createElement(AgentPill));
    expect($('.ya-dock .ya-pillbar')).toHaveLength(1);
  });

  it('each tab keeps its own unsent draft, New chat included', () => {
    data.chats = [chat('a', 'Summarize my inbox'), chat('b', 'Plan Thursday')];
    act(() => setAgentChat('a'));
    act(() => setUI({ agent: true, agentMin: false }));
    render(createElement(AgentPanel));
    const box = () => document.querySelector<HTMLTextAreaElement>('.ya-comp textarea')!;
    type(box(), 'reply to Lena');
    act(() => setAgentChat('b'));
    expect(box().value).toBe('');
    type(box(), 'keep mornings clear');
    act(() => setAgentChat(null));
    expect(box().value).toBe('');
    type(box(), 'a new question');
    click($('.ya-tab .go').find((x) => x.textContent === 'Summarize my inbox'));
    expect(box().value).toBe('reply to Lena');
    click($('.ya-tab .go').find((x) => x.textContent === 'Plan Thursday'));
    expect(box().value).toBe('keep mornings clear');
    expect(drafts.get(agentDraftKey(null)).text).toBe('a new question');
    expect(tabTitles()).toEqual(['Summarize my inbox', 'Plan Thursday', 'New chat']);
    click($('.ya-tab .go').find((x) => x.textContent === 'New chat'));
    expect(getAgentChat()).toBeNull();
    expect(box().value).toBe('a new question');
  });
});

describe('yoji Agent tabs: every way back to a chat keeps the tabs (docs/agent-tabs.md)', () => {
  const A = chat('a', 'Chat A'), B = chat('b', 'Chat B'), C = chat('c', 'Chat C');
  const strip = () => $('.ya-tab').map((t) => (t.classList.contains('on') ? '*' : '') + t.querySelector('.t')!.textContent);
  const draw = () => render(createElement('div', null, createElement(History, { conn: null, chats: data.chats, open: getAgentChat() }), createElement(ChatTabs, { chats: data.chats, open: getAgentChat(), busy: false, title: null })));
  const tab = (title: string) => click($('.ya-tab .go').find((x) => x.textContent === title));
  const fromHistory = (title: string) => {
    click($('[aria-label="Chat history"]')[0]);
    click($('.ya-hrow .go').find((x) => x.querySelector('.t')!.textContent === title));
  };
  /** Sends a question from New chat the way the composer does; the server answers with `chatId` when you call the result. */
  const ask = (chatId: string) => {
    let answer = () => undefined as void;
    const client = {
      mutation: () => new Promise((resolve) => (answer = () => resolve({ chatId, messageId: 'm' + chatId }))),
      connectionState: () => ({ isWebSocketConnected: true }),
      subscribeToConnectionState: () => () => undefined,
    };
    keepAgentSends({ read: () => null, write: () => undefined });
    act(() => queueAgentSend({ client } as unknown as Parameters<typeof queueAgentSend>[0], { id: 'q-' + chatId, chat: null, text: 'q', context: null }));
    return async () => {
      await act(async () => {
        answer();
        await new Promise((r) => setTimeout(r, 0));
      });
    };
  };
  const restart = () =>
    act(() => {
      stop?.();
      stop = tabs.trackAgentTabs();
    });

  it('the report: chat A, New chat, back to A by its tab keeps A and New chat as tabs', () => {
    data.chats = [A];
    act(() => setAgentChat('a'));
    act(() => setAgentChat(null));
    draw();
    expect(strip()).toEqual(['Chat A', '*New chat']);
    tab('Chat A');
    draw();
    expect(getAgentChat()).toBe('a');
    expect(strip()).toEqual(['*Chat A', 'New chat']);
    tab('New chat');
    draw();
    expect(strip()).toEqual(['Chat A', '*New chat']);
  });

  it('back to A through History keeps New chat as a tab too', () => {
    data.chats = [A];
    act(() => setAgentChat('a'));
    act(() => setAgentChat(null));
    draw();
    fromHistory('Chat A');
    draw();
    expect(strip()).toEqual(['*Chat A', 'New chat']);
  });

  it('chat A, then chat B sent from New chat, back to A by tab, History or pill: both tabs stay, in order', async () => {
    data.chats = [A, B];
    act(() => setAgentChat('a'));
    act(() => setAgentChat(null));
    await ask('b')();
    expect(getAgentChat()).toBe('b');
    draw();
    expect(strip()).toEqual(['Chat A', '*Chat B']);
    tab('Chat A');
    draw();
    expect(strip()).toEqual(['*Chat A', 'Chat B']);
    tab('Chat B');
    fromHistory('Chat A');
    draw();
    expect(strip()).toEqual(['*Chat A', 'Chat B']);
    act(() => setUI({ agent: true, agentMin: true }));
    act(() => setAgentChat('b'));
    render(createElement(AgentPill));
    click($('.ya-dock .ya-pillbar.other')[0]);
    expect(getAgentChat()).toBe('a');
    expect(tabs.agentTabs().tabs).toEqual(['a', 'b']);
  });

  it('closing and reopening the panel (⌘J, the sidebar row) leaves the tabs and the open chat as they were', () => {
    data.chats = [A, B];
    act(() => setAgentChat('a'));
    act(() => setAgentChat('b'));
    act(() => setAgentChat(null));
    act(() => setAgentChat('a'));
    act(() => setUI({ agent: true, agentMin: false }));
    render(createElement(AgentPanel));
    expect(strip()).toEqual(['*Chat A', 'Chat B', 'New chat']);
    act(() => root!.unmount());
    root = null;
    render(createElement(AgentPanel));
    expect(strip()).toEqual(['*Chat A', 'Chat B', 'New chat']);
  });

  it('a question sent from New chat turns that tab into its chat in place, even after you moved to another chat', async () => {
    data.chats = [A, B, C];
    act(() => setAgentChat('a'));
    act(() => setAgentChat(null));
    const answered = ask('b');
    act(() => setAgentChat('c'));
    draw();
    expect(strip()).toEqual(['Chat A', 'New chat', '*Chat C']);
    await answered();
    draw();
    expect(getAgentChat()).toBe('c');
    expect(strip()).toEqual(['Chat A', 'Chat B', '*Chat C']);
  });

  it('there is one New chat tab: New chat again goes back to it, and × closes it like any tab', () => {
    data.chats = [A, B];
    act(() => setAgentChat('a'));
    act(() => setAgentChat(null));
    act(() => setAgentChat('b'));
    act(() => setAgentChat(null));
    draw();
    expect(strip()).toEqual(['Chat A', '*New chat', 'Chat B']);
    click($('.ya-tab.on .x')[0]);
    draw();
    expect(getAgentChat()).toBe('b');
    expect(strip()).toEqual(['Chat A', '*Chat B']);
  });

  it('a new chat with nothing else open is no tab, so the first chat you open stands alone', () => {
    data.chats = [A];
    expect(tabs.agentTabs().tabs).toEqual([]);
    act(() => setAgentChat('a'));
    expect(tabs.agentTabs().tabs).toEqual(['a']);
    act(() => tabs.closeTab('a'));
    expect(getAgentChat()).toBeNull();
    expect(tabs.agentTabs().tabs).toEqual([]);
  });

  it('minimized, New chat gets its own pill and a click opens it', () => {
    data.chats = [A];
    act(() => setAgentChat('a'));
    act(() => setAgentChat(null));
    act(() => setAgentChat('a'));
    act(() => setUI({ agent: true, agentMin: true }));
    render(createElement(AgentPill));
    expect($('.ya-dock .ya-pillbar').map((p) => p.querySelector('.t')!.textContent)).toEqual(['New chat', 'Chat A']);
    click($('.ya-dock .ya-pillbar.other')[0]);
    expect(getAgentChat()).toBeNull();
  });

  it('New chat does not count toward the five, and a chat starting in the background never closes the one you are in', () => {
    expect(tabs.withTab(['a', 'b', 'c', 'd', 'e'], tabs.NEW_TAB)).toEqual(['a', 'b', 'c', 'd', 'e', tabs.NEW_TAB]);
    expect(tabs.withTab(['a', tabs.NEW_TAB, 'b', 'c', 'd', 'e'], 'f')).toEqual([tabs.NEW_TAB, 'b', 'c', 'd', 'e', 'f']);
    expect(tabs.withTab(['a', 'b', 'c', 'd', 'e'], 'f', 'a')).toEqual(['a', 'c', 'd', 'e', 'f']);
    expect(tabs.withStarted(['a', tabs.NEW_TAB, 'c'], 'b', 'c')).toEqual(['a', 'b', 'c']);
    expect(tabs.withStarted(['a', 'c'], 'b', 'c')).toEqual(['a', 'c', 'b']);
    expect(tabs.withStarted(['a', 'b', tabs.NEW_TAB], 'b', 'b')).toEqual(['a', 'b']);
  });

  it('keeps every tab, New chat included, across a relaunch, and the panel opens on New chat', () => {
    data.chats = [A, B];
    act(() => setAgentChat('a'));
    act(() => setAgentChat(null));
    act(() => setAgentChat('b'));
    tabs.reloadAgentTabs();
    act(() => setAgentChat(null));
    restart();
    expect(tabs.agentTabs().tabs).toEqual(['a', tabs.NEW_TAB, 'b']);
    localStorage.setItem('yoji.agentTabs', JSON.stringify({ tabs: ['a', 'b'], seen: {}, since: SINCE }));
    tabs.reloadAgentTabs();
    restart();
    expect(tabs.agentTabs().tabs).toEqual(['a', 'b', tabs.NEW_TAB]);
  });

  it('deleting a chat from History closes its tab', () => {
    data.chats = [A, B];
    act(() => setAgentChat('a'));
    act(() => setAgentChat('b'));
    draw();
    act(() => tabs.closeTab('b'));
    expect(getAgentChat()).toBe('a');
    expect(tabs.agentTabs().tabs).toEqual(['a']);
  });
});
