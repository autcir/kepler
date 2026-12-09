// @vitest-environment jsdom
// Opening yoji Agent on Mac leaves focus on the panel, not in its composer, so the app's shortcuts keep working:
// Enter starts typing, Esc in the composer steps back out to the panel and Esc again closes it.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AgentConn, AgentMessage } from '../../shared/agentClient';

const chats = vi.hoisted(() => ({} as Record<string, unknown[]>));
vi.mock('../../shared/agentClient', async (original) => ({
  ...(await original<typeof import('../../shared/agentClient')>()),
  agentModelOptions: () => Promise.resolve([]),
  useAgentChats: () => [],
  useAgentMessages: (_conn: unknown, chatId: string | null) => (chatId ? chats[chatId] : undefined),
  useModelStatus: () => ({ active: { kind: 'anthropic', name: 'Anthropic', model: 'm' }, providers: [{ _id: 'a1', kind: 'anthropic', name: 'Anthropic', model: 'm', active: true }], house: null }),
  useAgentModel: () => ({ pick: { provider: 'a1', kind: 'anthropic', name: 'Anthropic', model: 'm' }, missing: false }),
  useVoiceStatus: () => undefined,
}));
const conn = vi.hoisted(() => ({
  key: 'k',
  client: { mutation: () => new Promise(() => undefined), connectionState: () => ({ isWebSocketConnected: true }), subscribeToConnectionState: () => () => undefined },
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
const { getUI, setUI } = await import('./store');
const { AgentPanel } = await import('./AgentPanel');

const msg = (over: Partial<AgentMessage> & { _id: string }): AgentMessage => ({ _creationTime: 0, chatId: 'c1', role: 'user', text: '', status: 'done', steps: [], cards: [], createdAt: 1_000, ...over }) as AgentMessage;
chats.c1 = [msg({ _id: 'u0', text: 'What is due today?' }), msg({ _id: 'r0', role: 'assistant', text: 'Two tasks are due today.', doneAt: 3_000 })];
chats.c2 = [msg({ _id: 'u1', chatId: 'c2' as AgentMessage['chatId'], text: 'Plan my Friday' })];

let root: Root | null = null;
const panel = () => document.querySelector<HTMLElement>('.ya-panel')!;
const composer = () => document.querySelector<HTMLTextAreaElement>('.ya-panel textarea')!;
const press = (el: Element, key: string) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  act(() => void el.dispatchEvent(e));
  return e;
};
const open = () => {
  act(() => setAgentChat('c1'));
  act(() => setUI({ agent: true, agentMin: false }));
  root = createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root!.render(createElement(AgentPanel)));
};

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  act(() => setUI({ agent: false, agentMin: false }));
});

describe('yoji Agent on Mac: focus', () => {
  it('opens with focus on the panel, not in the composer, and leaves single keys to the app', () => {
    open();
    expect(document.activeElement).toBe(panel());
    for (const key of ['j', 'k', 'e', 'z', 'c', 'f']) expect(press(panel(), key).defaultPrevented).toBe(false);
    expect(composer().value).toBe('');
  });

  it('starts typing on Enter, steps out on the first Esc and closes on the second', () => {
    open();
    const enter = press(panel(), 'Enter');
    expect(enter.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(composer());
    press(composer(), 'Escape');
    expect(document.activeElement).toBe(panel());
    expect(getUI().agent).toBe(true);
    press(panel(), 'Escape');
    expect(getUI().agent).toBe(false);
  });

  it('moves another chat onto the panel, but keeps you in the composer when you were typing there', () => {
    open();
    act(() => setAgentChat('c2'));
    expect(document.activeElement).toBe(panel());
    act(() => composer().focus());
    act(() => setAgentChat('c1'));
    expect(document.activeElement).toBe(composer());
  });

  it('hands focus back to the app when it closes', () => {
    open();
    act(() => composer().focus());
    act(() => setUI({ agent: false, agentMin: false }));
    expect(document.activeElement).toBe(document.body);
  });
});
