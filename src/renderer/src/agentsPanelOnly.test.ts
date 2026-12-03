import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AgentConnection } from '../../shared/agentAdapter';
import type { CapyChat } from '../../shared/agentsPanel';
import type { Captain, CaptainView } from '../../shared/captains';
import { CANVAS, CANVAS_NAME } from '../../shared/canvasAgent';
import { slow } from '../../../scripts/testTimeout';

// The agents panel is the only Agents list: whatever the old beta switch (yoji.display's agentsBeta) or the old
// All, Capy and agent tab (yoji.agentsFilter) were left at on this Mac, Agents draws Captains and Chats in one list,
// the Captain's composer has its model picker, and Settings has no switch for it.

const saved = vi.hoisted(() => {
  const saved = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as Storage;
  Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) });
  return saved;
});
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useSyncExternalStore: (subscribe: () => () => void, get: () => unknown) => react.useSyncExternalStore(subscribe, get, get) };
});

const captain: Captain = { id: 'cap1', name: 'Halcyon', color: '#AE69B1', avatar: { emoji: '🎬' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 2, unread: false, lastActivityAt: 20 };
const chat: CapyChat = { id: 'jam_chat', title: 'Launch tweet copy', status: 'idle', needsYou: false, unread: false, lastActivityAt: 10, createdAt: 1, line: 'Three options are in.' };
const caps = { start: true, attachments: false, media: false, questions: true, needsYou: true, crew: false, workItems: false, cancel: false };
const conns: AgentConnection[] = [
  { id: 'c1', kind: 'capy', label: 'Capy', status: 'active', capabilities: caps },
];
const view: CaptainView = { captain, needs: [], crew: [], before: null, messages: [{ id: 'm1', mine: false, at: 1, text: 'The cut is in.' }] };
const source = {};

vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useIntegrations: () => ({ providers: [], connections: [], calendars: [], ready: true, error: null, source }),
  useAgentConnections: () => conns,
  useCaptains: () => ({ captains: [captain], error: null, refresh: () => undefined }),
  useCaptain: () => ({ view, error: null, earlier: [], more: false, loadingEarlier: false, loadEarlier: () => undefined, refresh: async () => undefined }),
}));
vi.mock('./agentsUi', async (original) => ({
  ...(await original<typeof import('./agentsUi')>()),
  useAgents: () => ({ chats: [], archived: [], ready: true, error: null, source, needsYou: 0 }),
}));
vi.mock('../../shared/integrations', async (original) => ({
  ...(await original<typeof import('../../shared/integrations')>()),
  useCapyChatsFrom: () => ({ chats: [chat], error: null }),
}));

/** A fresh launch with these prefs on disk: Agents, and Settings → Agents, where Capy's defaults live. */
async function launch(display: string | null, filter: string | null = null): Promise<{ agents: string; settings: string }> {
  saved.clear();
  if (display !== null) saved.set('yoji.display', display);
  if (filter !== null) saved.set('yoji.agentsFilter', filter);
  vi.resetModules();
  const { Agents } = await import('./Agents');
  const { Settings } = await import('./layers/Settings');
  const { setUI } = await import('./store');
  setUI({ settingsSection: 'agents' });
  return { agents: renderToStaticMarkup(createElement(Agents)), settings: renderToStaticMarkup(createElement(Settings)) };
}

const STORED: [string, string | null][] = [
  ['off', JSON.stringify({ agentsBeta: false })],
  ['on', JSON.stringify({ agentsBeta: true })],
  ['a string', JSON.stringify({ agentsBeta: 'false' })],
  ['null', JSON.stringify({ agentsBeta: null })],
  ['never set', JSON.stringify({ density: 'compact' })],
  ['no prefs at all', null],
];

describe('the agents panel is the only Agents list, whatever the old switch was left at', () => {
  it.each(STORED)('draws Captains and Chats in one list with the composer model picker when it was %s', async (_, display) => {
    const { agents, settings } = await launch(display);
    expect(agents).toContain('Halcyon');
    expect(agents).toContain('Launch tweet copy');
    expect(agents.indexOf('Halcyon')).toBeLessThan(agents.indexOf('Launch tweet copy'));
    expect(agents).toMatch(/>Captains</);
    expect(agents).toMatch(/>Chats</);
    expect(agents).toContain('aria-label="New chat"');
    expect(agents).not.toContain('ibx-tabs');
    expect(agents).not.toContain('Filter agents');
    expect(agents).toContain('cap-reply-row');
    expect(agents).toContain('class="mpk-pill ');
    expect(agents).toContain('placeholder="Ask anything"');
    expect(settings).not.toContain('New agents panel');
    expect(settings).toContain('Default model');
    expect(settings).toContain('aria-label="Capy project"');
  }, slow(15_000));

  it(`ignores the old All, Capy and ${CANVAS_NAME} tab and forgets it on launch`, async () => {
    const { agents } = await launch(JSON.stringify({ agentsBeta: false }), CANVAS);
    expect(agents).toContain('Halcyon');
    expect(agents).not.toContain('ibx-tabs');
    expect(saved.has('yoji.agentsFilter')).toBe(false);
  });

  it('drops the old switch from the saved prefs on the next write, keeping the rest', async () => {
    await launch(JSON.stringify({ agentsBeta: false, density: 'comfortable' }));
    const { getUI, setUI } = await import('./store');
    expect('agentsBeta' in getUI()).toBe(false);
    expect(getUI().density).toBe('comfortable');
    setUI({ weekStart: 'sunday' });
    expect(JSON.parse(saved.get('yoji.display')!)).not.toHaveProperty('agentsBeta');
    expect(JSON.parse(saved.get('yoji.display')!).density).toBe('comfortable');
  });
});
