import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Captain, CaptainView } from '../../shared/captains';
import { CANVAS_NAME } from '../../shared/canvasAgent';

const saved = vi.hoisted(() => {
  const saved = new Map<string, string>([['yoji.capy.hideAgents', '1']]);
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as Storage;
  return saved;
});
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useSyncExternalStore: (subscribe: () => () => void, get: () => unknown) => react.useSyncExternalStore(subscribe, get, get) };
});

const captain: Captain = { id: 'cap1', name: 'Halcyon', color: '#AE69B1', avatar: { emoji: '🎬' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 2, unread: false, lastActivityAt: 0 };
const view: CaptainView = {
  captain,
  needs: [],
  crew: [],
  before: null,
  messages: [
    { id: 'm1', mine: false, at: 1, from: 'Storyboard pass → Halcyon', sender: { name: 'Storyboard pass', color: '#E0A033' }, text: 'Storyboard v2 is up.' },
    { id: 'm2', mine: false, at: 2, text: 'The cut is in.' },
  ],
};
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useCaptain: () => ({ view, error: null, earlier: [], more: false, loadingEarlier: false, loadEarlier: () => undefined, refresh: async () => undefined }),
}));

const { captainMenu } = await import('./Agents');
const { CaptainPane, CaptainRow } = await import('./Captains');

const act = { pin: vi.fn(), clear: vi.fn(), answer: vi.fn() };
const menu = (c: Captain) => captainMenu(c, act).flat();
const labels = (c: Captain) => menu(c).map((a) => a.label);
const pane = () => {
  const html = renderToStaticMarkup(createElement(CaptainPane, { id: captain.id, fallback: captain, source: { readCaptain: async () => undefined } as never, onChanged: () => undefined }));
  return { html, header: html.slice(html.indexOf('ibx-ph ag-ph'), html.indexOf('ibx-doc ag-doc')) };
};

describe('a Captain row’s right-click menu', () => {
  it('holds Pin, Archive and Open in Capy, with the keys that do the same, and no Hide agents', () => {
    expect(labels(captain)).toEqual(['Pin', 'Archive', 'Open in Capy', 'Copy link']);
    expect(Object.fromEntries(menu(captain).map((a) => [a.label, a.keys.join('')]))).toEqual({ Pin: 'P', Archive: 'E', 'Open in Capy': 'O', 'Copy link': 'L' });
  });

  it('says Unpin and Move out of Archived when those are what the action does', () => {
    expect(labels({ ...captain, pinnedAt: 5 })).toEqual(['Unpin', 'Archive', 'Open in Capy', 'Copy link']);
    expect(labels({ ...captain, cleared: true })).toEqual(['Move out of Archived', 'Open in Capy', 'Copy link']);
  });

  it('offers Mark answered while the Captain needs you, and Mark as needing you once yoji counts it answered', () => {
    expect(labels({ ...captain, needsYou: true })).toEqual(['Pin', 'Mark answered', 'Archive', 'Open in Capy', 'Copy link']);
    expect(labels({ ...captain, needsYou: true, answered: 'relayed', answeredVia: 'Juniper' })).toContain('Mark as needing you');
    const asking = { ...captain, needsYou: true };
    menu(asking).find((a) => a.label === 'Mark answered')!.run();
    expect(act.answer).toHaveBeenCalledWith(asking);
  });

  it('pins and archives that Captain', () => {
    menu(captain).find((a) => a.label === 'Pin')!.run();
    menu(captain).find((a) => a.label === 'Archive')!.run();
    expect(act.pin).toHaveBeenCalledWith(captain);
    expect(act.clear).toHaveBeenCalledWith(captain);
  });

  it('shows other agents’ messages in every Captain chat, even for someone who had Hide agents on, and forgets that switch', () => {
    expect(saved.has('yoji.capy.hideAgents')).toBe(false);
    expect(pane().html).toContain('Storyboard v2 is up.');
    expect(pane().html).toContain('The cut is in.');
  });
});

describe('the Captain chat header', () => {
  it('shows the Captain without Hide agents, Open in Capy, Pin or Archive buttons', () => {
    const { header } = pane();
    expect(header).toContain('Halcyon');
    expect(header).not.toContain('<button');
    for (const gone of ['Hide agents', 'Show agents', 'Open in Capy', 'aria-label="Pin"', 'Archive']) expect(header).not.toContain(gone);
  });
});

describe('right-clicking a row', () => {
  it(`leaves no ring on Captain or ${CANVAS_NAME} rows, and keyboard focus keeps its :focus-visible ring`, () => {
    const css = ['Agents.css', 'Inbox.css', 'styles.css'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
    expect(css).not.toMatch(/-row[^{}]*\.ctx\b[^{}]*\{[^}]*(box-shadow|outline)/);
    expect(css).toMatch(/\[role=option\][^{]*\):focus-visible\{box-shadow:var\(--focus-ring\)\}/);
    expect(css).toContain('--focus-ring:inset 0 0 0 1px var(--focus);');
    const row = renderToStaticMarkup(createElement(CaptainRow, { c: captain, on: false, now: 0, onPick: () => undefined, onMenu: () => undefined }));
    expect(row).not.toMatch(/class="(?:[^"]*\s)?ctx[\s"]/);
  });

  it('keeps the right-clicked row lit, with its hover fill and no ring, while its menu is open', () => {
    const css = readFileSync(new URL('Inbox.css', import.meta.url), 'utf8');
    expect(css).toContain('.ibx-row.ctx:not(.on){background:var(--section)}');
    const row = renderToStaticMarkup(createElement(CaptainRow, { c: captain, on: false, menu: true, now: 0, onPick: () => undefined, onMenu: () => undefined }));
    expect(row).toMatch(/class="[^"]*\bctx\b/);
  });
});
