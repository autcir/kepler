// @vitest-environment jsdom
// Long agent chats draw a window of their messages (chatWindow): the newest on open, more above as you scroll up, at
// most WINDOW_MAX at once, and the message at the top of the view never moves while the window does. Drawn with the
// Captain pane on a stand-in layout: every message is ROW px tall and the pane shows VIEW px.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Captain, CaptainMessage, CaptainView } from '../../shared/captains';
import { WINDOW_MAX, WINDOW_OPEN, WINDOW_STEP, windowAt, windowDown, windowSpan, windowUp } from './chatWindow';
import type { IntegrationsSource } from './integrationsData';

const data = vi.hoisted(() => ({ chats: {} as Record<string, CaptainMessage[]> }));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useCaptain: (id: string) => ({ view: data.chats[id] ? viewOf(id, data.chats[id]) : null, error: null, earlier: [], more: false, loadingEarlier: false, loadEarlier: () => undefined, refresh: async () => undefined }),
}));

const captainOf = (id: string): Captain => ({ id, name: id, color: '#000', avatar: { emoji: '⭐' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0 });
const viewOf = (id: string, messages: CaptainMessage[]): CaptainView => ({ captain: captainOf(id), needs: [], crew: [], before: null, messages });

const ROW = 100, VIEW = 300;
const scrolled = new WeakMap<Element, number>();
const isList = (el: Element) => el.classList.contains('ag-doc');
const heightOf = (el: Element) => (el instanceof HTMLElement && el.dataset.place ? ROW : 0);
const contentOf = (el: Element) => [...el.children].reduce((sum, c) => sum + heightOf(c), 0);

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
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

const sent: string[] = [];
const source = new Proxy({}, { get: (_, k) => (k === 'then' || k === 'connection' || k === 'peek' ? undefined : k === 'watch' ? () => () => undefined : k === 'sendCaptain' ? async (_id: string, text: string) => void sent.push(text) : async () => undefined) }) as unknown as IntegrationsSource;
const messages = (chat: string, n: number): CaptainMessage[] => Array.from({ length: n }, (_, i) => ({ id: `${chat}-${i}`, mine: i % 2 === 0, text: `Message ${i}`, at: 0 }));

let root: Root, host: HTMLElement;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  sent.length = 0;
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (id: string) => act(() => root.render(createElement(CaptainPane, { key: id, id, source, onChanged: () => undefined })));
const list = () => host.querySelector<HTMLElement>('.ag-doc')!;
const drawn = () => [...list().querySelectorAll<HTMLElement>('[data-place]')].map((r) => r.dataset.place!);
/** The message at the top of the view and how far its top sits above the view's top. */
const atTop = () => {
  const i = Math.floor(list().scrollTop / ROW);
  return { key: drawn()[i], hidden: list().scrollTop - i * ROW };
};
const scrollTo = (top: number) => act(() => {
  list().dispatchEvent(new Event('wheel'));
  list().scrollTop = top;
  list().dispatchEvent(new Event('scroll'));
});

describe('the window of a long chat', () => {
  it('starts at the newest messages, and moves a step at a time up to its most', () => {
    const keys = Array.from({ length: 1200 }, (_, i) => String(i));
    const open = windowAt(keys);
    expect(windowSpan(open, keys)).toEqual({ start: 1200 - WINDOW_OPEN, end: 1200 });
    expect(open?.last).toBeNull();
    let w = open;
    const steps = Math.ceil((WINDOW_MAX - WINDOW_OPEN) / WINDOW_STEP) + 2;
    for (let i = 0; i < steps; i++) w = windowUp(w, keys);
    expect(windowSpan(w, keys)).toEqual({ start: 1200 - WINDOW_OPEN - steps * WINDOW_STEP, end: 1200 - WINDOW_OPEN - steps * WINDOW_STEP + WINDOW_MAX });
    for (let i = 0; i < steps; i++) w = windowDown(w, keys);
    expect(windowSpan(w, keys)).toEqual({ start: 1200 - WINDOW_MAX, end: 1200 });
    expect(w?.last).toBeNull();
  });

  it('opens around a message further up, and keeps drawing the newest as they arrive', () => {
    const keys = Array.from({ length: 300 }, (_, i) => String(i));
    const w = windowAt(keys, '100');
    expect(windowSpan(w, keys)).toEqual({ start: 100 - WINDOW_OPEN / 2, end: 100 + WINDOW_OPEN / 2 });
    expect(windowSpan(windowAt(keys), [...keys, 'new'])).toEqual({ start: 300 - WINDOW_OPEN, end: 301 });
  });
});

describe('a long agent chat', () => {
  it('draws only its newest messages when it opens, at its end', () => {
    data.chats.long = messages('long', 1200);
    show('long');
    expect(drawn()).toHaveLength(WINDOW_OPEN);
    expect(drawn().at(-1)).toBe('long-1199');
    expect(list().scrollTop).toBe(WINDOW_OPEN * ROW - VIEW);
  });

  it('draws earlier messages as you scroll up without moving the one you are reading', () => {
    data.chats.up = messages('up', 1200);
    show('up');
    scrollTo(150);
    const before = atTop();
    expect(before).toEqual({ key: `up-${1200 - WINDOW_OPEN + 1}`, hidden: 50 });
    expect(drawn()).toHaveLength(WINDOW_OPEN + WINDOW_STEP);
    expect(atTop()).toEqual(before);
  });

  it('never draws more than WINDOW_MAX messages, however far up you scroll, and draws the later ones again on the way down', () => {
    data.chats.far = messages('far', 1200);
    show('far');
    for (let i = 0; i < 12; i++) scrollTo(50);
    expect(drawn()).toHaveLength(WINDOW_MAX);
    expect(drawn()[0]).toBe(`far-${1200 - WINDOW_OPEN - 12 * WINDOW_STEP}`);
    expect(host.querySelector('.cap-jump')).not.toBeNull();
    const first = 1200 - WINDOW_OPEN - 12 * WINDOW_STEP, bottom = drawn()[WINDOW_MAX - VIEW / ROW];
    scrollTo(list().scrollHeight - VIEW);
    expect(drawn()).toHaveLength(WINDOW_MAX);
    expect(drawn()[0]).toBe(`far-${first + WINDOW_STEP}`);
    expect(drawn().at(-1)).toBe(`far-${first + WINDOW_MAX + WINDOW_STEP - 1}`);
    expect(atTop()).toEqual({ key: bottom, hidden: 0 });
  });

  it('jumps back to the newest message from far up', () => {
    data.chats.back = messages('back', 1200);
    show('back');
    for (let i = 0; i < 12; i++) scrollTo(50);
    expect(drawn()).not.toContain('back-1199');
    act(() => host.querySelector<HTMLButtonElement>('.cap-jump')!.click());
    expect(drawn().at(-1)).toBe('back-1199');
    expect(drawn()).toHaveLength(WINDOW_OPEN);
    expect(list().scrollTop).toBe(WINDOW_OPEN * ROW - VIEW);
  });

  it('reopens on the message you left it at far up, as chatPlace keeps it', () => {
    data.chats.kept = messages('kept', 1200);
    data.chats.short = messages('short', 5);
    show('kept');
    for (let i = 0; i < 8; i++) scrollTo(50);
    scrollTo(1230);
    const left = atTop();
    expect(Number(left.key!.split('-')[1])).toBeLessThan(1200 - WINDOW_MAX);
    show('short');
    show('kept');
    expect(drawn()).toContain(left.key);
    expect(drawn().length).toBeLessThanOrEqual(WINDOW_OPEN);
    expect(atTop()).toEqual(left);
  });

  it('sends from far up: back to the newest, with your message under them', async () => {
    data.chats.send = messages('send', 1200);
    show('send');
    for (let i = 0; i < 6; i++) scrollTo(50);
    const box = host.querySelector<HTMLTextAreaElement>('textarea')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, 'Thanks, Mara Quinn');
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => void box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(sent).toEqual(['Thanks, Mara Quinn']);
    show('send');
    expect(drawn().at(-1)).toBe('send-1199');
    expect(list().scrollTop).toBe(list().scrollHeight - VIEW);
    expect(host.querySelector('.ag-doc')!.textContent).toContain('Thanks, Mara Quinn');
  });
});
