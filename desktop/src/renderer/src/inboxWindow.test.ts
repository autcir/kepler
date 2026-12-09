// @vitest-environment jsdom
// The Mac Inbox draws only the rows near its viewport, so hundreds of notifications mount and scroll like a screenful.
// Spacers keep the scrollbar true, scrolling draws the rows it reaches, and j/k still reach and reveal any row.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InboxItem } from './integrationsData';
import { slow } from '../../../scripts/testTimeout';

const state = vi.hoisted(() => ({ items: [] as InboxItem[], reads: [] as string[], rerender: () => undefined as void }));

vi.mock('./integrationsData', async (original) => {
  const real = await original<typeof import('./integrationsData')>();
  const source = new Proxy({} as Record<string, unknown>, {
    get: (_, key) => {
      if (key === 'then') return undefined;
      if (key === 'scope') return 'test';
      if (key === 'watch') return () => () => undefined;
      if (key === 'setRead')
        return (ids: string[], read: boolean) => {
          if (read) state.reads.push(...ids);
          state.items = state.items.map((i) => (ids.includes(i._id) ? { ...i, read } : i));
          state.rerender();
          return Promise.resolve(null);
        };
      return () => Promise.resolve(null);
    },
  });
  return {
    ...real,
    useInbox: () => ({ items: state.items, unread: state.items.filter((i) => !i.read).length, ready: true, error: null, source }),
    useIntegrations: () => ({ connections: [], calendars: [], ready: true, error: null, source }),
  };
});

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => undefined;
  Element.prototype.scrollTo ??= function (this: Element, o?: ScrollToOptions | number) {
    if (typeof o === 'object' && o.top !== undefined) this.scrollTop = o.top;
    this.dispatchEvent(new Event('scroll'));
  } as Element['scrollTo'];
});

const { Inbox } = await import('./Inbox');

const item = (_id: string, author: string, title: string, createdAt: number): InboxItem => ({
  _id, provider: 'asana', connectionId: 'c1', externalId: `asana:${_id}`, kind: 'comment', title, body: `${title}. Notes from ${author}.`,
  author, context: 'Launch plan', url: `https://app.example.com/${_id}`, createdAt, read: false, archived: false,
});

let host: HTMLDivElement, root: Root;
const ROWS = 300, VIEW = 800;
const list = () => host.querySelector<HTMLElement>('.ibx-list')!;
const drawn = () => [...host.querySelectorAll<HTMLElement>('.ibx-row')].map((r) => r.dataset.id);
const key = (k: string) => act(() => void document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })));

const height = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')!;

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get(this: HTMLElement) { return this.classList.contains('ibx-list') ? VIEW : 0; } });
  state.items = Array.from({ length: ROWS }, (_, n) => item(`n${n}`, 'Ada Example', `Update ${n}`, ROWS - n));
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  state.rerender = () => void root.render(createElement(Inbox));
  act(() => root.render(createElement(Inbox)));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
  Object.defineProperty(Element.prototype, 'clientHeight', height);
});

describe('Mac Inbox: a long list draws only the rows near the viewport', () => {
  it('draws a screenful and its overscan, not all 300 rows, behind spacers as tall as the rest', () => {
    const rows = drawn();
    expect(rows[0]).toBe('n0');
    expect(rows.length).toBeGreaterThan(VIEW / 76);
    expect(rows.length).toBeLessThan(60);
    const gaps = host.querySelectorAll<HTMLElement>('.ibx-gap');
    expect(parseFloat(gaps[0]!.style.height)).toBe(0);
    expect(parseFloat(gaps[1]!.style.height)).toBeGreaterThan((ROWS - 60) * 70);
  });

  it('draws the rows a scroll reaches and drops the ones it left', () => {
    act(() => {
      list().scrollTop = 150 * 76;
      list().dispatchEvent(new Event('scroll'));
    });
    const rows = drawn();
    expect(rows).toContain('n150');
    expect(rows).not.toContain('n0');
    expect(rows.length).toBeLessThan(60);
  });

  it('follows j past the drawn rows, scrolling the selected row into view', () => {
    for (let i = 0; i < 80; i++) key('j');
    expect(host.querySelector('.ibx-row.on')?.textContent).toContain('Update 80');
    expect(list().scrollTop).toBeGreaterThan(80 * 76 - VIEW);
    for (let i = 0; i < 80; i++) key('k');
    expect(host.querySelector('.ibx-row.on')?.textContent).toContain('Update 0');
    expect(list().scrollTop).toBe(0);
  }, slow(15_000));
});
