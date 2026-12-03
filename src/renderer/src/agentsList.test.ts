import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Captain } from '../../shared/captains';
import { SLIDE_CSS, SLIDE_MS } from '../../shared/motion';
import { CANVAS } from '../../shared/canvasAgent';

vi.hoisted(() => {
  const saved = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as Storage;
});
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useSyncExternalStore: (subscribe: () => () => void, get: () => unknown) => react.useSyncExternalStore(subscribe, get, get) };
});

const { AGENT_VIEWS, captainKeys, rowHolds } = await import('./Agents');
const { ViewTabs } = await import('./ViewTabs');
type AgentsView = import('./Agents').AgentsView;
const { CaptainRow } = await import('./Captains');
const { listAge } = await import('./integrationsData');

const captain: Captain = { id: 'cap1', name: 'Halcyon', color: '#AE69B1', avatar: { emoji: '🎬' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 2, unread: false, lastActivityAt: 0 };
const css = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('A on the shown Captain', () => {
  const act = () => ({ pin: vi.fn(), clear: vi.fn(), answer: vi.fn(), open: vi.fn(), copy: vi.fn() });

  it('marks a Captain that needs you answered, as its menu’s A does', () => {
    const a = act(), asking = { ...captain, needsYou: true };
    const keys = captainKeys(asking, a);
    expect(Object.keys(keys).sort()).toEqual(['a', 'e', 'l', 'o', 'p']);
    keys.a!();
    expect(a.answer).toHaveBeenCalledWith(asking);
  });

  it('marks it as needing you again once yoji counts it answered', () => {
    const a = act(), answered = { ...captain, needsYou: true, answered: 'relayed' as const };
    captainKeys(answered, a).a!();
    expect(a.answer).toHaveBeenCalledWith(answered);
  });

  it('does nothing on a Captain that doesn’t need you, and has no P once archived', () => {
    expect(captainKeys(captain, act()).a).toBeUndefined();
    expect(captainKeys({ ...captain, cleared: true }, act()).p).toBeUndefined();
  });
});

describe('a right-click menu stays with its row', () => {
  const list = (rows: Record<string, number>) => ({ querySelectorAll: () => Object.entries(rows).map(([flip, offsetTop]) => ({ dataset: { flip }, offsetTop })) }) as unknown as ParentNode;

  it('holds while the row is where it was, scrolled or not', () => {
    expect(rowHolds(list({ [`${CANVAS}:a`]: 547, [`${CANVAS}:b`]: 600 }), { key: `${CANVAS}:a`, top: 547 })).toBe(true);
  });

  it('closes once the row moves, as when a new turn lifts "App-icon set" from 547 to 432', () => {
    expect(rowHolds(list({ [`${CANVAS}:a`]: 432 }), { key: `${CANVAS}:a`, top: 547 })).toBe(false);
  });

  it('closes once the row leaves the list, as when it’s archived on the phone', () => {
    expect(rowHolds(list({ [`${CANVAS}:b`]: 547 }), { key: `${CANVAS}:a`, top: 547 })).toBe(false);
    expect(rowHolds(null, { key: `${CANVAS}:a`, top: 547 })).toBe(false);
  });

  it('holds on a chat listed twice when either of its rows is where the menu opened', () => {
    const twice = { querySelectorAll: () => [{ dataset: { flip: 'capychat:t1' }, offsetTop: 120 }, { dataset: { flip: 'capychat:t1' }, offsetTop: 640 }] } as unknown as ParentNode;
    expect(rowHolds(twice, { key: 'capychat:t1', top: 640 })).toBe(true);
    expect(rowHolds(twice, { key: 'capychat:t1', top: 300 })).toBe(false);
  });
});

describe('Archived is a tab at the top, as in the Inbox', () => {
  it('draws Active and Archived with the Inbox\'s ViewTabs', () => {
    expect(AGENT_VIEWS.map((t) => t.label)).toEqual(['Active', 'Archived']);
    const tabs = renderToStaticMarkup(createElement(ViewTabs<AgentsView>, { label: 'Agents views', tabs: AGENT_VIEWS, value: 'archived', onChange: () => undefined }));
    expect(tabs).toContain('class="view-tabs" role="tablist"');
    expect(tabs).toContain('aria-selected="true" class="on">Archived');
  });

  it('leaves no Archived row at the foot of the list', () => {
    const css = readFileSync(new URL('Agents.css', import.meta.url), 'utf8');
    expect(css).toContain('.ag-list{display:flex;flex-direction:column;');
    expect(css).not.toContain('.ag-foot');
  });
});

describe('Agents rows glide like Tasks rows', () => {
  it('marks each Captain row for the FLIP glide by its key', () => {
    const row = renderToStaticMarkup(createElement(CaptainRow, { c: captain, on: false, now: 0, onPick: () => undefined, onMenu: () => undefined }));
    expect(row).toContain('data-flip="capy:cap1"');
  });

  it('is one Tab stop: only the shown row (or the list\'s first) takes Tab', () => {
    const props = { c: captain, now: 0, onPick: () => undefined, onMenu: () => undefined };
    expect(renderToStaticMarkup(createElement(CaptainRow, { ...props, on: true }))).toContain('tabindex="0"');
    expect(renderToStaticMarkup(createElement(CaptainRow, { ...props, on: false }))).toContain('tabindex="-1"');
    expect(renderToStaticMarkup(createElement(CaptainRow, { ...props, on: false, tab: true }))).toContain('tabindex="0"');
  });

  it('glides every list on the one 250 ms slide #271 gave the sidebar', () => {
    expect(SLIDE_MS).toBe(250);
    expect(css('styles.css')).toContain('--ease-standard:' + SLIDE_CSS.replace(/0\./g, '.') + ';');
    const motion = css('motion.ts');
    expect(motion).toContain('duration: SLIDE_MS, easing: SLIDE_CSS');
    expect(motion).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
  });
});

describe('press feedback', () => {
  it('scales send, attach, mic and play like every other button, and dims them instead under Reduce Motion', () => {
    const styles = css('styles.css');
    const pressed = /:is\(([^)]*)\):not\(:disabled\):active\{transform:scale\(\.97\)\}/.exec(styles)?.[1] ?? '';
    for (const b of ['.ibx-send', '.ibx-clip', '.ya-mic', '.ibx-audio-play']) expect(pressed.split(',')).toContain(b);
    const reduced = styles.slice(styles.lastIndexOf('@media (prefers-reduced-motion:reduce){'));
    expect(reduced).toMatch(/\.ibx-send[^{]*\):active\{transform:none\}/);
    expect(reduced).toContain(':is(.ibx-send,.ibx-clip,.ya-mic,.ibx-audio-play):not(:disabled):active{filter:brightness(.85)}');
  });

  it('darkens a row one step while it’s pressed', () => {
    expect(css('Inbox.css')).toContain('.ibx-row:active{background:var(--sec-h)}');
  });
});

describe('the pins line up on every row', () => {
  const now = new Date(2026, 10, 16, 12, 0).getTime(), day = 86400e3;
  const shape = /^(now|\d{1,2}[mhd]|[A-Z][a-z]{2} \d{1,2}|\d{4})$/;

  it('labels ages up to "May 30", and an earlier year as the year alone', () => {
    expect(listAge(now - 4 * 60e3, now)).toBe('4m');
    expect(listAge(now - 3 * 3600e3, now)).toBe('3h');
    expect(listAge(now - day, now)).toBe('1d');
    expect(listAge(new Date(2026, 10, 3).getTime(), now)).toBe('Nov 3');
    expect(listAge(new Date(2026, 9, 28).getTime(), now)).toBe('Oct 28');
    expect(listAge(new Date(2026, 4, 30).getTime(), now)).toBe('May 30');
    expect(listAge(new Date(2025, 8, 2).getTime(), now)).toBe('2025');
    for (let t = now; t > now - 800 * day; t -= day / 3) expect(listAge(t, now)).toMatch(shape);
  });

  it('shows a pinned row’s time alone at rest, with no pin beside it and no fixed-width time column', () => {
    const row = renderToStaticMarkup(createElement(CaptainRow, { c: { ...captain, pinnedAt: 1, lastActivityAt: now - 60e3 }, on: false, now, onPick: () => undefined, onMenu: () => undefined, onPin: () => undefined }));
    expect(row).toMatch(/<span class="ibx-time"[^>]*><span class="ag-ago">1m<\/span><\/span>/);
    expect(row).not.toContain('ibx-pin');
    expect(row).toContain('<button type="button" class="ag-pin on" title="Unpin  P" aria-label="Unpin" aria-pressed="true">');
    expect(css('Inbox.css')).toContain('.ibx-time{flex:none;display:inline-flex;align-items:center;gap:5px;');
    expect(css('Agents.css')).not.toContain('min-width:var(--ag-ago)');
  });

  it('hides the pin at rest and draws it over the time on hover or keyboard focus, so nothing moves', () => {
    const agents = css('Agents.css');
    expect(agents).toContain('.ag-row .ibx-l1{position:relative}');
    expect(agents).toMatch(/\.ag-pin\{display:none;position:absolute;top:50%;right:-5px;/);
    expect(agents).toContain('.ag-row:hover .ag-pin,:where(:root:not(.pointer)) .ag-row:focus-within .ag-pin{display:grid}');
    expect(agents).toContain('.ag-row:hover:has(.ag-pin) .ibx-time,:where(:root:not(.pointer)) .ag-row:focus-within:has(.ag-pin) .ibx-time{visibility:hidden}');
    expect(agents).not.toMatch(/\.ibx-time\{display:none\}/);
    expect(agents).not.toMatch(/\.ag-row:is\([^)]*focus-within[^)]*\) \.ag-pin/);
  });

  it('shows a Captain last active in an earlier year by its year', () => {
    const row = renderToStaticMarkup(createElement(CaptainRow, { c: { ...captain, pinnedAt: 1, lastActivityAt: new Date(2025, 4, 30).getTime() }, on: false, now, onPick: () => undefined, onMenu: () => undefined }));
    expect(row).toContain('<span class="ag-ago">2025</span>');
  });
});
