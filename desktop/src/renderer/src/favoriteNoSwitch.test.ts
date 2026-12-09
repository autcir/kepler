// @vitest-environment jsdom
// A new message never moves the view: with the legacy sidebar and agent list mounted on a live fake backend, a favorited Captain
// that posts while you're reading something else only changes its badges. The tab, the page and the chat on screen
// stay where you left them; only your own click or a keyboard shortcut moves them.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Captain } from '../../shared/captains';

vi.hoisted(() => {
  globalThis.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as unknown as typeof matchMedia;
});

/** A backend that answers each live query from \`set\` and pushes every change to its watchers, as Convex does. */
const backend = vi.hoisted(() => {
  const data = new Map<string, unknown>();
  const watchers = new Set<{ name: string; push: (value: unknown, error: string | null) => void }>();
  const views = new Map<string, unknown>();
  const source = new Proxy({} as Record<string, unknown>, {
    get(_target, key: string) {
      if (key === 'then') return undefined;
      if (key === 'peek') return (name: string) => data.get(name);
      if (key === 'watch') return (name: string, _args: unknown, push: (value: unknown, error: string | null) => void) => {
        const w = { name, push };
        watchers.add(w);
        if (data.has(name)) queueMicrotask(() => push(data.get(name), null));
        return () => void watchers.delete(w);
      };
      if (key === 'captain') return (id: string) => Promise.resolve(views.get(id));
      return () => Promise.resolve(null);
    },
  });
  const set = (name: string, value: unknown) => {
    data.set(name, value);
    for (const w of watchers) if (w.name === name) w.push(value, null);
  };
  return { set, source, views };
});

vi.mock('../../shared/integrations', async (original) => ({
  ...(await original<typeof import('../../shared/integrations')>()),
  useIntegrationsSourceFor: () => backend.source,
  getIntegrationsSource: () => backend.source,
}));
vi.mock('../../shared/agentClient', async (original) => ({
  ...(await original<typeof import('../../shared/agentClient')>()),
  useAgentChats: () => [],
  useAgentMessages: () => [],
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
  Object.defineProperty(document, 'fonts', { value: new EventTarget(), configurable: true });
  globalThis.requestIdleCallback ??= ((run: () => void) => setTimeout(run, 0)) as unknown as typeof requestIdleCallback;
  globalThis.cancelIdleCallback ??= ((id: number) => clearTimeout(id)) as unknown as typeof cancelIdleCallback;
  Element.prototype.scrollIntoView ??= () => undefined;
  Element.prototype.animate ??= (() => ({ cancel() {}, finished: Promise.resolve() })) as unknown as typeof Element.prototype.animate;
});

const captain = (id: string, name: string, more: Partial<Captain> = {}): Captain => ({ id, name, color: '#6B7BD6', avatar: { emoji: '🌙' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0, ...more });
const view = (c: Captain) => ({ captain: c, messages: [], needs: [], crew: [], waitingOn: [] });
const quiet = [captain('halcyon', 'Halcyon', { lastActivityAt: 20 }), captain('bramble', 'Bramble', { lastActivityAt: 10 })];
/** Bramble posts: it sorts to the top, unread and needing you. */
const posted = (at: number) => [captain('bramble', 'Bramble', { lastActivityAt: at, unread: true, needsYou: true }), captain('halcyon', 'Halcyon', { lastActivityAt: 20 })];

const { setConfig } = await import('./config');
const { addFavorite } = await import('./favorites');
const { getUI, setUI, useUI } = await import('./store');
const { Tabs, getTabsState, openTab } = await import('./Tabs');
const { openAgents } = await import('./actions');
const { Sidebar } = await import('./Sidebar');
const { Agents } = await import('./Agents');

function LegacyNavigation() {
  const { page } = useUI();
  return createElement('main', null,
    createElement(Tabs, { shortcutsEnabled: false, onNavigate: (route) => {
      if (route.kind === 'chat') setUI({ page: 'chat', chat: route.id });
      else if (route.kind === 'agents' || route.kind === 'tasks') setUI({ page: route.kind, chat: null });
    } }),
    createElement(Sidebar), page === 'agents' ? createElement(Agents) : null);

}

let root: Root;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 150))));
const favorites = () => [...document.querySelectorAll<HTMLButtonElement>('.nav.favs .ni')];
const order = () => favorites().map((b) => b.querySelector('.nm')!.textContent);
const favorite = (name: string) => favorites().find((b) => b.textContent?.includes(name))!;
const shown = () => ({ tabs: structuredClone(getTabsState()), page: getUI().page, chat: getUI().chat, agentChat: getUI().agentChat, agentShown: getUI().agentShown });
let at = 100;
const bramblePosts = async () => {
  await act(async () => backend.set('agents:captains', posted(++at)));
  await settle();
};

beforeAll(async () => {
  setConfig({ convexUrl: 'http://127.0.0.1:3210', theme: 'light', accounts: { list: [], active: null } } as never);
  backend.set('agents:captains', quiet);
  backend.set('agents:list', []);
  backend.set('capyChats:list', []);
  for (const c of quiet) backend.views.set(c.id, view(c));
  addFavorite('capy:halcyon');
  addFavorite('capy:bramble');
  await act(async () => {
    root = createRoot(document.body.appendChild(document.createElement('div')));
    root.render(createElement(LegacyNavigation));
  });
  await settle();
});
afterAll(() => act(() => root.unmount()));

describe('a new message to a favorite never moves the view', () => {
  it('leaves another favorite open on its own page, and only Bramble’s badge changes', async () => {
    await act(async () => favorite('Halcyon').click());
    await settle();
    const before = shown();
    expect(before).toMatchObject({ page: 'chat', chat: 'capy:halcyon' });
    expect(favorite('Bramble').querySelector('.fav-st .ag-badge.need')).toBeNull();
    await bramblePosts();
    expect(shown()).toEqual(before);
    expect(favorite('Halcyon').classList.contains('on')).toBe(true);
    expect(favorite('Bramble').classList.contains('on')).toBe(false);
    expect(favorite('Bramble').querySelector('.fav-st .ag-badge.need')).not.toBeNull();
  });

  it('keeps Favorites in the order you set when the second favorite posts', async () => {
    expect(order()).toEqual(['Halcyon', 'Bramble']);
    await bramblePosts();
    expect(order()).toEqual(['Halcyon', 'Bramble']);
    expect(favorite('Bramble').querySelector('.fav-st .ag-badge.need')).not.toBeNull();
  });

  it('leaves Tasks on screen', async () => {
    await act(async () => openTab({ kind: 'tasks' }));
    await settle();
    const before = shown();
    await bramblePosts();
    expect(shown()).toEqual(before);
    expect(before.page).toBe('tasks');
  });

  it('keeps the Captain picked in Agents while Bramble sorts above it', async () => {
    await act(async () => openAgents());
    await settle();
    const halcyon = [...document.querySelectorAll<HTMLElement>('.ag-row')].find((r) => r.textContent?.includes('Halcyon'))!;
    await act(async () => halcyon.click());
    await settle();
    const before = shown();
    expect(before).toMatchObject({ page: 'agents', agentChat: 'capy:halcyon', agentShown: 'capy:halcyon' });
    await bramblePosts();
    expect(shown()).toEqual(before);
    expect([...document.querySelectorAll('.ag-row')][0]!.textContent).toContain('Bramble');
  });
});
