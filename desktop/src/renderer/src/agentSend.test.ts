// @vitest-environment jsdom
// Sending to Kepler Agent, typed or from a quick action, draws your question and the reply under it once: when the
// server's copy replaces the one on this Mac, in a new chat or one you're in, both stay the same nodes on screen, so
// the bubble never plays its entrance twice and Thinking never restarts.
import { act, createElement, useSyncExternalStore } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AgentConn, AgentMessage } from '../../shared/agentClient';

const live = vi.hoisted(() => {
  const chats: Record<string, unknown[] | undefined> = {};
  const listeners = new Set<() => void>();
  return {
    chats,
    set(chat: string, messages: unknown[] | undefined) {
      chats[chat] = messages;
      for (const l of listeners) l();
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
});

vi.mock('../../shared/agentClient', async (original) => ({
  ...(await original<typeof import('../../shared/agentClient')>()),
  agentModelOptions: () => Promise.resolve([]),
  useAgentChats: () => [],
  useAgentMessages: (_conn: unknown, chatId: string | null) => useSyncExternalStore(live.subscribe, () => (chatId ? live.chats[chatId] : undefined)),
  useModelStatus: () => ({ active: { kind: 'anthropic', name: 'Anthropic', model: 'm' }, providers: [{ _id: 'a1', kind: 'anthropic', name: 'Anthropic', model: 'm', active: true }], house: null }),
  useAgentModel: () => ({ pick: { provider: 'a1', kind: 'anthropic', name: 'Anthropic', model: 'm' }, missing: false }),
  useVoiceStatus: () => undefined,
}));

const server = vi.hoisted(() => ({ sent: [] as { args: Record<string, unknown>; answer: (r: { chatId: string; messageId: string }) => void }[] }));
const conn = vi.hoisted(() => ({
  key: 'k',
  client: {
    mutation: (_f: unknown, args: Record<string, unknown>) => new Promise((answer) => server.sent.push({ args, answer })),
    connectionState: () => ({ isWebSocketConnected: true }),
    subscribeToConnectionState: () => () => undefined,
  },
}));
vi.mock('./data', async (original) => ({ ...(await original<typeof import('./data')>()), useAgentConn: () => conn as unknown as AgentConn }));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollTo ??= (() => undefined) as unknown as Element['scrollTo'];
});

const { setAgentChat } = await import('../../shared/agentClient');
const { agentOutbox, removeAgentSend } = await import('../../shared/agentOutbox');
const { setUI } = await import('./store');
const { AgentPanel } = await import('./AgentPanel');

const msg = (over: Partial<AgentMessage> & { _id: string }): AgentMessage => ({ _creationTime: 0, chatId: 'c1', role: 'user', text: '', status: 'done', steps: [], cards: [], createdAt: 1_000, ...over }) as AgentMessage;
const history = [
  msg({ _id: 'u0', text: 'What is due today?' }),
  msg({ _id: 'r0', role: 'assistant', text: 'Two tasks are due today.', doneAt: 3_000, choices: ['Show overdue tasks', 'Plan my Friday'] }),
];

let root: Root | null = null;
const $ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const mount = () => {
  act(() => setUI({ agent: true, agentMin: false }));
  root = createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root!.render(createElement(AgentPanel)));
};
const type = (text: string) => {
  const box = $('.ya-panel textarea')[0] as HTMLTextAreaElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, text);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  act(() => void box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
};
/** Your newest question and the reply under it, as the nodes on screen. */
const lastTurn = () => {
  const you = $('.ya-list > .ya-you').at(-1)!;
  return { you, reply: you.nextElementSibling as HTMLElement };
};
/** The server answers the send, and its query shows the turn: your question under its requestId, and a working reply. */
const land = async (chat: string, before: AgentMessage[]) => {
  const s = server.sent.at(-1)!, requestId = s.args.requestId as string, text = s.args.text as string, chatId = chat as AgentMessage['chatId'];
  await act(async () => s.answer({ chatId: chat, messageId: 'r9' }));
  act(() => live.set(chat, [...before, msg({ _id: 'u9', chatId, text, requestId, createdAt: 5_000 }), msg({ _id: 'r9', chatId, role: 'assistant', status: 'working', createdAt: 5_001 })]));
};

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  for (const x of agentOutbox()) removeAgentSend(x.id);
  server.sent.length = 0;
});

describe('Kepler Agent: a send never remounts what it drew', () => {
  it('a typed question in a chat you are in keeps its bubble and its reply when the server copy lands', async () => {
    act(() => live.set('c1', history));
    act(() => setAgentChat('c1'));
    mount();
    type('Anything from Lena today?');
    const before = lastTurn();
    expect(before.you.textContent).toBe('Anything from Lena today?');
    expect(before.reply.querySelector('[aria-label="Kepler is working"]')).not.toBeNull();
    await land('c1', history);
    const after = lastTurn();
    expect(after.you).toBe(before.you);
    expect(after.reply).toBe(before.reply);
    expect(after.you.dataset.place).toBe('u9');
    expect($('.ya-list > .ya-you')).toHaveLength(2);
  });

  it('a quick action under a reply takes the same path, and its bubble and reply stay put too', async () => {
    act(() => live.set('c1', history));
    act(() => setAgentChat('c1'));
    mount();
    act(() => $('.ya-acts button').find((b) => b.textContent === 'Plan my Friday')!.click());
    expect(server.sent.at(-1)!.args).toMatchObject({ text: 'Plan my Friday', chatId: 'c1' });
    const before = lastTurn();
    await land('c1', history);
    expect(lastTurn().you).toBe(before.you);
    expect(lastTurn().reply).toBe(before.reply);
  });

  it('a quick action that starts a new chat keeps its nodes while the chat gets its id and its messages load', async () => {
    act(() => setAgentChat(null));
    mount();
    const ask = $('.ya-sug').find((b) => b.querySelector('.k')?.textContent === '↵')!;
    const text = ask.querySelector('.t')!.textContent!;
    act(() => ask.click());
    expect(server.sent.at(-1)!.args).toMatchObject({ text });
    expect(server.sent.at(-1)!.args.chatId).toBeUndefined();
    const before = lastTurn();
    await act(async () => server.sent.at(-1)!.answer({ chatId: 'c2', messageId: 'r9' }));
    expect(lastTurn().you).toBe(before.you);
    expect(lastTurn().reply).toBe(before.reply);
    await land('c2', []);
    expect(lastTurn().you).toBe(before.you);
    expect(lastTurn().reply).toBe(before.reply);
    expect($('.ya-list > .ya-you')).toHaveLength(1);
  });
});
