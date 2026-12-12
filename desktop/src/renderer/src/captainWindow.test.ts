// @vitest-environment jsdom
// A Captain's chat loads its history a page at a time as you scroll up, and draws only a window of it (chatWindow):
// scrolling far up a long Captain chat used to draw every page loaded so far. Drawn on a stand-in layout: every message
// is ROW px tall and the pane shows VIEW px.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Captain, CaptainMessage, CaptainView } from '../../shared/captains';
import { slow } from '../../../scripts/testTimeout';
import { WINDOW_MAX, WINDOW_OPEN } from './chatWindow';

const state = vi.hoisted(() => ({ view: null as CaptainView | null, earlier: [] as CaptainMessage[], more: true, loads: 0 }));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useCaptain: () => ({ view: state.view, error: null, earlier: state.earlier, more: state.more, loadingEarlier: false, loadEarlier: () => void state.loads++, refresh: async () => undefined }),
}));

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

const TOTAL = 900, PAGE = 30;
const messages: CaptainMessage[] = Array.from({ length: TOTAL }, (_, i) => ({ id: `m-${i}`, mine: i % 3 === 0, at: 0, text: `Note ${i} for Ada Example` }));
const captain = (id: string): Captain => ({ id, name: 'Halcyon', color: '#AE69B1', avatar: { emoji: '🎩' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0 });
const source = new Proxy({}, { get: (_, k) => (k === 'then' || k === 'connection' || k === 'peek' ? undefined : k === 'watch' ? () => () => undefined : async () => undefined) }) as never;

let root: Root, host: HTMLElement;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (id: string, loaded: number) => {
  state.earlier = messages.slice(TOTAL - loaded, TOTAL - PAGE);
  state.more = loaded < TOTAL;
  state.view = { captain: captain(id), needs: [], crew: [], ask: null, messages: messages.slice(TOTAL - PAGE), before: null };
  act(() => root.render(createElement(CaptainPane, { key: id, id, fallback: captain(id), source, onChanged: () => undefined })));
};
const list = () => host.querySelector<HTMLElement>('.ag-doc')!;
const drawn = () => [...list().querySelectorAll<HTMLElement>('[data-place]')].map((r) => r.dataset.place!);
const atTop = () => drawn()[Math.floor(list().scrollTop / ROW)];
const scrollTo = (top: number) => act(() => {
  list().dispatchEvent(new Event('wheel'));
  list().scrollTop = top;
  list().dispatchEvent(new Event('scroll'));
});

describe('scrolling far up a long Captain chat', () => {
  it('loads earlier pages only once the window reaches the first message loaded, and never draws more than WINDOW_MAX', () => {
    state.loads = 0;
    let loaded = PAGE;
    show('far', loaded);
    expect(drawn()).toHaveLength(PAGE);
    for (let i = 0; i < 200 && drawn()[0] !== 'm-0'; i++) {
      const loads = state.loads;
      scrollTo(50);
      if (state.loads === loads) continue;
      const reading = atTop();
      loaded += PAGE;
      show('far', loaded);
      expect(atTop()).toBe(reading);
      expect(drawn().length).toBeLessThanOrEqual(WINDOW_MAX);
    }
    expect(drawn()[0]).toBe('m-0');
    expect(drawn()).toHaveLength(WINDOW_MAX);
    expect(state.loads).toBe(TOTAL / PAGE - 1);
    expect(host.querySelectorAll('.ag-doc > [data-msg]').length).toBeLessThanOrEqual(WINDOW_MAX);
  }, slow(15_000));

  it('jumps back to the newest message from the top of the history', () => {
    show('back', TOTAL);
    for (let i = 0; i < 100 && drawn()[0] !== 'm-0'; i++) scrollTo(50);
    expect(drawn()[0]).toBe('m-0');
    act(() => host.querySelector<HTMLButtonElement>('.cap-jump')!.click());
    expect(drawn().at(-1)).toBe(`m-${TOTAL - 1}`);
    expect(drawn()).toHaveLength(WINDOW_OPEN);
    expect(list().scrollTop).toBe(list().scrollHeight - VIEW);
  }, slow(15_000));
});
