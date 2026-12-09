import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Captain } from '../../shared/captains';

vi.hoisted(() => {
  const saved = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as Storage;
});
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useSyncExternalStore: (subscribe: () => () => void, get: () => unknown) => react.useSyncExternalStore(subscribe, get, get) };
});

const { AgentRow, ChatRow, StarterPane } = await import('./AgentsBeta');
const { CaptainRow } = await import('./Captains');

const row = { on: false, tab: false, menu: false, now: 0, onPick: () => undefined, onMenu: () => undefined };
const captain = (over: Partial<Captain> = {}): Captain => ({ id: 'cap1', name: 'Halcyon', color: '#AE69B1', avatar: { emoji: '🎬' }, status: 'waiting', needsYou: false, crewNeedsYou: 0, crewCount: 4, unread: false, lastActivityAt: 0, ...over });
const agent = (c: Captain) => renderToStaticMarkup(createElement(AgentRow, { ...row, c }));
const chat = (props: { line?: string; needs?: boolean; unread?: boolean }) =>
  renderToStaticMarkup(createElement(ChatRow, { ...row, id: 'capychat:1', title: 'Launch tweet copy', at: 0, unread: false, source: 'capy', ...props }));

describe('agents panel rows stay quiet (status lines live in In flight)', () => {
  it('draws no pin on a pinned agent or chat at rest; its only pin is the hover button', () => {
    const pinned = [
      renderToStaticMarkup(createElement(AgentRow, { ...row, c: captain({ pinnedAt: 1 }), onPin: () => undefined })),
      renderToStaticMarkup(createElement(ChatRow, { ...row, id: 'capychat:1', title: 'Launch tweet copy', at: 0, pinnedAt: 1, unread: false, source: 'capy', onPin: () => undefined })),
    ];
    for (const html of pinned) {
      expect(html).not.toContain('ibx-pin');
      expect(html).not.toContain('aria-label="Pinned"');
      expect(html).toMatch(/<span class="ibx-time"[^>]*><span class="ag-ago">[^<]+<\/span><\/span>/);
      expect(html.slice(html.indexOf('ibx-rt')).match(/<svg/g)).toHaveLength(1);
      expect(html).toContain('class="ag-pin on"');
    }
  });

  it('shows an agent’s status word in plain grey under its name: no crew count, needs-you words, icons, shimmer or orange', () => {
    const words: [Captain, string][] = [[captain({ status: 'working' }), 'Working'], [captain(), 'Waiting'], [captain({ status: 'idle', crewCount: 0 }), 'Idle'], [captain({ queued: true }), 'Queued'], [captain({ needsYou: true }), 'Waiting'], [captain({ crewNeedsYou: 1, status: 'idle' }), 'Idle'], [captain({ needsYou: true, answered: 'relayed', answeredVia: 'Juniper' }), 'Waiting']];
    for (const [c, word] of words) {
      const html = agent(c);
      expect(html).toContain(`<div class="ibx-ctx">${word}</div>`);
      expect(html).not.toContain('agb-one');
      expect(html).not.toMatch(/in crew|crew thread|Needs you<|Answered|agb-line|agb-needs|ag-shimmer/);
      expect(html.slice(html.indexOf('ibx-rt'))).not.toContain('<svg');
    }
  });

  it('draws the same status word on an archived Captain’s row, instead of the old crew and needs-you lines', () => {
    const old = (c: Captain) => renderToStaticMarkup(createElement(CaptainRow, { on: false, now: 0, onPick: () => undefined, onMenu: () => undefined, c }));
    expect(old(captain({ needsYou: true, crewNeedsYou: 1 }))).toContain('<div class="ibx-ctx">Waiting</div>');
    expect(old(captain({ status: 'working' }))).toContain('<div class="ibx-ctx">Working</div>');
    for (const c of [captain({ needsYou: true, crewNeedsYou: 1 }), captain({ status: 'working' }), captain({ status: 'idle' })]) expect(old(c)).not.toMatch(/Needs you<|in crew|crew thread|ag-shimmer/);
  });

  it('keeps the unread dot and the needs-you badge on an agent that needs you', () => {
    const html = agent(captain({ needsYou: true }));
    expect(html).toMatch(/class="ibx-row[^"]*\bunread\b/);
    expect(html).toContain('aria-label="Needs you"');
    expect(html).toContain('<i class="ag-badge need">1</i>');
    expect(agent(captain({ crewNeedsYou: 2 }))).toMatch(/class="ibx-row[^"]*\bunread\b/);
  });

  it('shows a chat’s newest message in plain grey, with no status words, icons or orange', () => {
    const html = chat({ line: 'Three options for the launch tweet' });
    expect(html).toContain('<div class="ibx-ctx">Three options for the launch tweet</div>');
    expect(html).not.toMatch(/agb-line|agb-needs|ag-shimmer/);
    expect(html.slice(html.indexOf('ibx-rt'))).not.toContain('<svg');
  });

  it('lights a chat that needs you like an unread one, without a Needs you line', () => {
    const html = chat({ needs: true, line: 'Should the FAQ mention the annual discount?' });
    expect(html).toMatch(/class="ibx-row[^"]*\bunread\b/);
    expect(html).not.toContain('Needs you');
  });

  it('draws a chat with nothing said yet on one line', () => {
    const html = chat({});
    expect(html).not.toContain('ibx-ctx');
    expect(html).toContain('agb-one');
  });
});

describe('no New chat and New Captain buttons beside the panel title', () => {
  it('leaves the header to the title, with New chat on the Chats + and a new Capy chat on the Captains +', () => {
    const src = readFileSync(new URL('Agents.tsx', import.meta.url), 'utf8');
    expect(src).not.toContain('agb-head-acts');
    expect(src).not.toMatch(/New Captain<|New agent</);
    expect(src).toContain("add={sec.id === 'chats' ? { label: t('chats.new'), run: () => newChat() } : sec.id === 'agents' && capyConn && !sec.starter ? { label: t('agents.list.newCapyChat'), run: () => newChat(capyConn.id) } : undefined}");
  });

  it('offers only Set up on the starter, or Connect Capy', () => {
    const pane = (capy: boolean) => renderToStaticMarkup(createElement(StarterPane, { capy, onSetUp: () => undefined }));
    expect(pane(true)).toContain('>Set up ');
    expect(pane(true)).not.toMatch(/New Captain|New agent/);
    expect(pane(false)).toContain('Connect Capy');
  });
});
