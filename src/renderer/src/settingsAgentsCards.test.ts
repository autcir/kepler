import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AgentConnection } from '../../shared/agentAdapter';
import { CANVAS, CANVAS_NAME } from '../../shared/canvasAgent';

// Settings › Agents keeps each agent's settings on its own card: Capy's default model and project under Capy's key,
// once Capy is connected, and Clear finished chats on the agent's card, once the agent is connected (it only clears agent chats).

vi.hoisted(() => {
  const saved = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as Storage;
  Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) });
});
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useSyncExternalStore: (subscribe: () => () => void, get: () => unknown) => react.useSyncExternalStore(subscribe, get, get) };
});

const state = vi.hoisted(() => ({ agents: [] as unknown[], connections: [] as unknown[], providers: [] as unknown[] }));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useAgentConnections: () => state.agents,
  useIntegrations: () => ({ providers: state.providers, connections: state.connections, calendars: [], ready: true, error: null, source: null }),
  useIntegrationsSource: () => null,
  useModelDefaults: () => undefined,
}));

const { Settings } = await import('./layers/Settings');
const { setUI } = await import('./store');

const capy: AgentConnection = { id: 'c1', kind: 'capy', label: 'Capy', status: 'active', capabilities: { start: true, attachments: false, media: false, questions: true, needsYou: true, crew: false, workItems: false, cancel: false } };
const canvasConn = { _id: 'a1', provider: CANVAS, label: 'sam@example.com', status: 'active' };
const cards = (html: string): string[] => [...html.matchAll(/<section class="st-card si-card" aria-label="([^"]+)"/g)].map((m) => m[1]!);
const card = (html: string, label: string): string => html.split('<section class="st-card si-card" aria-label="').find((s) => s.startsWith(label + '"')) ?? '';
const page = (): string => {
  setUI({ settingsSection: 'agents' });
  return renderToStaticMarkup(createElement(Settings));
};

describe('Settings › Agents cards', () => {
  it(`has a card for Capy and one for ${CANVAS_NAME}, and none for Claude Code, Codex, Cursor or a custom agent`, () => {
    state.agents = [capy];
    state.providers = [{ provider: CANVAS, configured: true }];
    state.connections = [canvasConn];
    const html = page();
    expect(cards(html)).toEqual(['Capy', CANVAS_NAME]);
    expect(html).not.toMatch(/Claude Code|Codex|Cursor|Custom agent|this Mac/);
  });

  it('shows Capy’s default model and project on its card, under the key, only once Capy is connected', () => {
    state.agents = [];
    expect(page()).not.toContain('Default model');
    state.agents = [capy];
    const html = card(page(), 'Capy');
    expect(html.indexOf('Replace key')).toBeLessThan(html.indexOf('Default model'));
    expect(html.indexOf('Default model')).toBeLessThan(html.indexOf('aria-label="Capy project"'));
  });

  it(`shows Clear finished chats on ${CANVAS_NAME}’s card only once ${CANVAS_NAME} is connected`, () => {
    state.agents = [];
    state.providers = [{ provider: CANVAS, configured: true }];
    state.connections = [];
    expect(card(page(), CANVAS_NAME)).toContain(`Chat with your ${CANVAS_NAME} canvases from Agents.`);
    expect(page()).not.toContain('Clear finished chats after');
    state.connections = [canvasConn];
    expect(card(page(), CANVAS_NAME)).toContain('Clear finished chats after');
    expect(page()).not.toContain('internal design harness');
  });
});
