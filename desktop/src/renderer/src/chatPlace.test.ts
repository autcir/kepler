// @vitest-environment jsdom
// Agents page chats reopen where you left them, the way the ⌘J panel's do (chatPlace, one store for both): a chat left at
// its end opens at its end and follows what arrives; one left scrolled up opens on the same message with Jump to latest,
// and what arrives doesn't move it; one never opened starts at its end. Drawn here with the Captain
// pane on a stand-in layout: every message is ROW px tall and the pane shows VIEW px.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Captain, CaptainMessage, CaptainView } from '../../shared/captains';
import type { IntegrationsSource } from './integrationsData';

const data = vi.hoisted(() => ({ chats: {} as Record<string, CaptainMessage[]> }));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useCaptain: (id: string) => ({ view: data.chats[id] ? viewOf(id, data.chats[id]) : null, error: null, earlier: [], more: false, loadingEarlier: false, loadEarlier: () => undefined, refresh: async () => undefined }),
}));

const captainOf = (id: string): Captain => ({ id, name: id, color: '#000', avatar: { emoji: '⭐' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0 });
const viewOf = (id: string, messages: CaptainMessage[]): CaptainView => ({ captain: captainOf(id), needs: [], crew: [], before: null, messages });

const ROW = 100, VIEW = 300;
/** Rows that have grown since they were drawn (an image loading), by data-place. */
const tall = new Map<string, number>();
const resized: (() => void)[] = [];
const scrolled = new WeakMap<Element, number>();
const isList = (el: Element) => el.classList.contains('ag-doc');
const heightOf = (el: Element) => (el instanceof HTMLElement && el.dataset.place ? (tall.get(el.dataset.place) ?? ROW) : 0);
const contentOf = (el: Element) => [...el.children].reduce((sum, c) => sum + heightOf(c), 0);

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    constructor(cb: () => void) {
      resized.push(cb);
    }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
  const proto = HTMLElement.prototype;
  Object.defineProperty(proto, 'clientHeight', { configurable: true, get(this: HTMLElement) { return isList(this) ? VIEW : heightOf(this); } });
  Object.defineProperty(proto, 'scrollHeight', { configurable: true, get(this: HTMLElement) { return isList(this) ? Math.max(VIEW, contentOf(this)) : heightOf(this); } });
  Object.defineProperty(proto, 'scrollTop', {
    configurable: true,
    get(this: HTMLElement) { return scrolled.get(this) ?? 0; },
    set(this: HTMLElement, v: number) { scrolled.set(this, Math.max(0, Math.min(v, this.scrollHeight - this.clientHeight))); },
  });
  proto.scrollTo = function (this: HTMLElement, o?: ScrollToOptions | number) { this.scrollTop = typeof o === 'object' ? (o.top ?? 0) : 0; } as HTMLElement['scrollTo'];
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const list = this.parentElement;
    if (isList(this) || !list || !isList(list)) return new DOMRect(0, 0, 0, isList(this) ? VIEW : 0);
    let top = -list.scrollTop;
    for (const c of list.children) {
      if (c === this) break;
      top += heightOf(c);
    }
    return new DOMRect(0, top, 0, heightOf(this));
  };
});

const { CaptainPane } = await import('./Captains');

const source = new Proxy({}, { get: (_, k) => (k === 'then' || k === 'connection' || k === 'peek' ? undefined : k === 'watch' ? () => () => undefined : async () => undefined) }) as unknown as IntegrationsSource;
const messages = (chat: string, n: number): CaptainMessage[] => Array.from({ length: n }, (_, i) => ({ id: `${chat}-${i}`, mine: i % 2 === 0, text: `Message ${i}`, at: i }));

let root: Root, host: HTMLElement;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  tall.clear();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** Shows chat `id` in the pane, as picking its row in the Agents list does (the pane is keyed by chat). */
const show = (id: string) => act(() => root.render(createElement(CaptainPane, { key: id, id, source, onChanged: () => undefined })));
const list = () => host.querySelector<HTMLElement>('.ag-doc')!;
const scrollTo = (top: number) => act(() => {
  list().dispatchEvent(new Event('wheel'));
  list().scrollTop = top;
  list().dispatchEvent(new Event('scroll'));
});
const jump = () => host.querySelector('.cap-jump')?.textContent ?? null;

describe('Agents page chats reopen where you left them', () => {
  it('opens a chat you have never opened at its end, before it paints', () => {
    data.chats.fresh = messages('fresh', 30);
    show('fresh');
    expect(list().scrollTop).toBe(30 * ROW - VIEW);
    expect(jump()).toBeNull();
  });

  it('puts a chat you scrolled up in back on the same message when you switch away and back, with Jump to latest', () => {
    data.chats.read = messages('read', 30);
    data.chats.other = messages('other', 10);
    show('read');
    scrollTo(1040);
    show('other');
    expect(list().scrollTop).toBe(10 * ROW - VIEW);
    show('read');
    expect(list().scrollTop).toBe(1040);
    expect(jump()).toBe('Jump to latest');
  });

  it('leaves a chat you scrolled up in where it is when a message arrives, and counts it', () => {
    data.chats.up = messages('up', 30);
    show('up');
    scrollTo(800);
    data.chats.up = messages('up', 31);
    show('up');
    expect(list().scrollTop).toBe(800);
    expect(jump()).toBe('1 new · Jump to latest');
  });

  it('keeps a chat left at its end at its end, following what arrives while you are away and while you are there', () => {
    data.chats.end = messages('end', 20);
    data.chats.away = messages('away', 5);
    show('end');
    show('away');
    data.chats.end = messages('end', 24);
    show('end');
    expect(list().scrollTop).toBe(24 * ROW - VIEW);
    data.chats.end = messages('end', 25);
    show('end');
    expect(list().scrollTop).toBe(25 * ROW - VIEW);
    expect(jump()).toBeNull();
  });

  it('holds the message you were on while what is above it lays out late, until you touch the list', () => {
    data.chats.late = messages('late', 30);
    data.chats.next = messages('next', 4);
    show('late');
    scrollTo(1500);
    show('next');
    show('late');
    expect(list().scrollTop).toBe(1500);
    tall.set('late-3', ROW + 250);
    act(() => resized.forEach((r) => r()));
    expect(list().scrollTop).toBe(1750);
    scrollTo(1200);
    tall.set('late-4', ROW + 250);
    act(() => resized.forEach((r) => r()));
    expect(list().scrollTop).toBe(1200);
  });

  it('opens a chat whose message has gone at its end', () => {
    data.chats.gone = messages('gone', 30);
    data.chats.elsewhere = messages('elsewhere', 3);
    show('gone');
    scrollTo(500);
    show('elsewhere');
    data.chats.gone = messages('gone', 30).slice(10);
    show('gone');
    expect(list().scrollTop).toBe(20 * ROW - VIEW);
  });
});
