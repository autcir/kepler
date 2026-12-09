// @vitest-environment jsdom
// Kepler Agent's way in on Mac: a grey blossom-and-"Agent" button under each Agents chat's composer, at its bottom-right edge, that
// toggles the panel like ⌘J and lights only while the panel is open, with the three most recent Kepler Agent chats as small
// chips to its left. The sidebar has no entry any more.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentConnection } from '../../shared/agentAdapter';
import type { AgentChat, AgentMessage } from '../../shared/agentClient';
import type { Captain, CaptainView } from '../../shared/captains';

const data = vi.hoisted(() => ({ messages: [] as AgentMessage[], chats: [] as AgentChat[], view: null as CaptainView | null, undo: [] as (() => Promise<boolean>)[] }));
vi.mock('./data', async (original) => ({
  ...(await original<typeof import('./data')>()),
  pushUndoStep: (revert: () => Promise<boolean>) => (data.undo.push(revert), () => undefined),
}));
vi.mock('../../shared/agentClient', async (original) => ({
  ...(await original<typeof import('../../shared/agentClient')>()),
  agentModelOptions: () => Promise.resolve([]),
  useAgentMessages: () => data.messages,
  useAgentChats: () => data.chats,
}));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useInboxUnread: () => 0,
  useCaptains: () => ({ captains: [] }),
  useCaptain: () => ({ view: data.view, error: null, earlier: [], more: false, loadingEarlier: false, loadEarlier: () => undefined, refresh: async () => undefined }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
  Object.defineProperty(document, 'fonts', { value: new EventTarget(), configurable: true });
  Element.prototype.scrollTo ??= (() => undefined) as unknown as Element['scrollTo'];
  Element.prototype.animate ??= (() => ({ cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate'];
});

const { getUI, setUI } = await import('./store');
const { getAgentChat, setAgentChat } = await import('../../shared/agentClient');
const { AgentButton, HOLD_REST, RECENT_CHATS, X_SLOT, chipChats, fitChips, recentChats } = await import('./AgentButton');
const { clearedChips, reloadAgentChips, trackAgentChips } = await import('./agentChips');
const { Sidebar } = await import('./Sidebar');
const { CaptainPane } = await import('./Captains');
const { DraftChatPane } = await import('./AgentsBeta');

let root: Root | null = null;
const render = (el: ReactElement) => {
  root ??= createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root!.render(el));
};
const entry = () => document.querySelector<HTMLButtonElement>('.ya-entry[aria-label="Kepler Agent"]')!;
const chips = () => [...document.querySelectorAll<HTMLButtonElement>('.ya-chat')];
const chat = (id: string, title: string, updatedAt: number, more: Partial<AgentChat> = {}) => ({ _id: id, title, updatedAt, working: false, ...more }) as AgentChat;

beforeEach(() => {
  data.messages = [];
  data.chats = [];
  data.undo = [];
  localStorage.clear();
  reloadAgentChips();
  setAgentChat(null);
  setUI({ agent: false, agentMin: false, sideHidden: false });
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('Kepler Agent button', () => {
  it('is the grey blossom with the word Agent, named Kepler Agent, with ⌘J in its tooltip', () => {
    render(createElement(AgentButton));
    expect(entry().getAttribute('aria-label')).toBe('Kepler Agent');
    expect(entry().title).toBe('Kepler Agent  ⌘J');
    expect(entry().textContent).toBe('Agent');
    expect(entry().querySelectorAll('svg.ya-mk path.c')).toHaveLength(5);
  });

  it('draws the blossom and the label in one grey, with a rounded-square fill around both on hover', () => {
    const css = readFileSync(resolve(import.meta.dirname, 'AgentPanel.css'), 'utf8');
    expect(css).toContain('.ya-entry{flex:none;height:28px;display:flex;align-items:center;gap:6px;padding:0 9px 0 8px;border-radius:7px;color:var(--text-3);');
    expect(css).toContain('.ya-entry:hover,.ya-entry.on{background:var(--sec);color:var(--text)}');
    expect(css).toContain('.ya-entry .ya-mk .c{fill:currentColor}');
  });

  it('in light, goes the composer model pill\'s dark grey (--text-2) on hover and while open, not --text black', () => {
    const css = readFileSync(resolve(import.meta.dirname, 'AgentPanel.css'), 'utf8');
    const picker = readFileSync(resolve(import.meta.dirname, 'ModelPicker.css'), 'utf8');
    const tokens = readFileSync(resolve(import.meta.dirname, 'styles.css'), 'utf8');
    expect(css).toContain(':root[data-theme=light] .ya-entry:hover,:root[data-theme=light] .ya-entry.on{color:var(--text-2)}');
    expect(picker).toMatch(/\.mpk-comp\{[^}]*color:var\(--text-2\)/);
    expect(tokens).toMatch(/:root\[data-theme=light\]\{[^}]*--text-2:/);
    for (const rule of css.match(/[^}]*\.ya-entry[^{]*\{[^}]*\}/g)!) expect(rule).not.toMatch(/#[0-9a-f]{3,8}\b|oklch|rgb/i);
  });

  it('opens the panel and lights while it is open, then closes it', () => {
    render(createElement(AgentButton));
    expect(entry().getAttribute('aria-pressed')).toBe('false');
    act(() => entry().click());
    expect(getUI()).toMatchObject({ agent: true, agentMin: false });
    expect(entry().classList.contains('on')).toBe(true);
    expect(entry().getAttribute('aria-pressed')).toBe('true');
    act(() => entry().click());
    expect(getUI().agent).toBe(false);
    expect(entry().classList.contains('on')).toBe(false);
  });

  it('stays dim while the panel is minimized, and opens it from there', () => {
    setUI({ agent: true, agentMin: true });
    render(createElement(AgentButton));
    expect(entry().classList.contains('on')).toBe(false);
    act(() => entry().click());
    expect(getUI()).toMatchObject({ agent: true, agentMin: false });
  });

  it('pulses the blossom while Kepler is working', () => {
    data.messages = [{ _id: 'm1', role: 'assistant', status: 'working' } as unknown as AgentMessage];
    render(createElement(AgentButton));
    expect(entry().querySelector('.ya-mk')!.classList.contains('live')).toBe(true);
  });
});

describe('the recent chats beside it', () => {
  it('shows the three most recent Kepler Agent chats to the left of the Agent button, the newest next to it', () => {
    expect(RECENT_CHATS).toBe(3);
    data.chats = [chat('a', 'test', 2_000), chat('b', 'what was the task for the video due today', 5_000), chat('c', 'Plan my week', 4_000), chat('d', 'Oldest one', 1_000)];
    render(createElement(AgentButton));
    expect(chips().map((c) => c.querySelector('.t')!.textContent)).toEqual(['test', 'Plan my week', 'what was the task for the video due today']);
    const row = document.querySelector('.ya-under')!;
    expect([...row.children].map((c) => c.className.trim())).toEqual(['ya-entry ya-chat', 'ya-entry ya-chat', 'ya-entry ya-chat', 'ya-entry']);
    expect(chips()[2]!.title).toBe('what was the task for the video due today');
    expect(chips()[2]!.getAttribute('aria-label')).toBe('Open what was the task for the video due today');
  });

  it('keeps the list the query gave when it is already in order, and copes with none', () => {
    const list = [chat('x', 'X', 3), chat('y', 'Y', 2)];
    expect(recentChats(list).map((c) => c._id)).toEqual(['x', 'y']);
    expect(list.map((c) => c._id)).toEqual(['x', 'y']);
    expect(recentChats(undefined)).toEqual([]);
    render(createElement(AgentButton));
    expect(chips()).toHaveLength(0);
    expect(document.querySelector('.ya-under')!.textContent).toBe('Agent');
    expect(chipChats(list, [])).toEqual([...list].reverse());
  });

  it('opens that chat in the panel on a click, from closed or minimized, and marks it while it is on screen', () => {
    data.chats = [chat('a', 'test', 2_000), chat('b', 'Plan my week', 5_000)];
    render(createElement(AgentButton));
    act(() => chips()[0]!.click());
    expect(getAgentChat()).toBe('a');
    expect(getUI()).toMatchObject({ agent: true, agentMin: false });
    expect(chips()[0]!.classList.contains('on')).toBe(true);
    expect(chips()[0]!.getAttribute('aria-current')).toBe('true');
    expect(chips()[1]!.classList.contains('on')).toBe(false);
    act(() => setUI({ agentMin: true }));
    expect(chips()[0]!.classList.contains('on')).toBe(false);
    act(() => chips()[1]!.click());
    expect(getAgentChat()).toBe('b');
    expect(getUI()).toMatchObject({ agent: true, agentMin: false });
  });

  it('marks a chat Kepler is working in with a spinner', () => {
    data.chats = [chat('a', 'Busy one', 2_000, { working: true }), chat('b', 'Quiet one', 1_000)];
    render(createElement(AgentButton));
    expect(chips()[1]!.querySelector('[aria-label="Working"] .ya-spin')).not.toBeNull();
    expect(chips()[0]!.querySelector('.ya-mark')).toBeNull();
  });

  it('draws each chip with the Agent button\'s own class, so its size, padding, radius, type and icon are the button\'s, cut to a short title', () => {
    data.chats = [chat('a', 'test', 2_000, { working: true })];
    render(createElement(AgentButton));
    expect(chips()[0]!.classList.contains('ya-entry')).toBe(true);
    const css = readFileSync(resolve(import.meta.dirname, 'AgentPanel.css'), 'utf8');
    expect(css).toContain('.ya-under{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:4px;min-width:0}');
    expect(css).toContain('.ya-chat{max-width:120px;box-shadow:inset 0 0 0 1px var(--b1);transition:max-width var(--dur-instant) var(--ease-enter)}');
    expect(css).toContain('.ya-entry .ya-mark{width:14px;height:14px}');
    expect(css.match(/\.ya-chat\{[^}]*\}/)![0]).not.toMatch(/height:|padding:|font|border-radius:|flex:/);
    expect(css).toContain('.ya-chat .t{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}');
    for (const rule of css.match(/[^}]*\.ya-(chat|row)[^{]*\{[^}]*\}/g)!) expect(rule).not.toMatch(/#[0-9a-f]{3,8}\b|oklch|rgb/i);
  });
});

describe('a row with no room for every chip', () => {
  it('puts away the chips that run past its left edge, oldest first, instead of shrinking them', () => {
    const row = document.body.appendChild(document.createElement('div'));
    const lefts = [100, 230, 360];
    row.getBoundingClientRect = () => ({ left: 200 - X_SLOT }) as DOMRect;
    for (const left of lefts) {
      const chip = row.appendChild(document.createElement('button'));
      chip.className = 'ya-entry ya-chat';
      chip.getBoundingClientRect = () => ({ left }) as DOMRect;
    }
    fitChips(row);
    expect([...row.children].map((c) => (c as HTMLElement).inert)).toEqual([true, false, false]);
    row.getBoundingClientRect = () => ({ left: 90 - X_SLOT }) as DOMRect;
    fitChips(row);
    expect([...row.children].map((c) => (c as HTMLElement).inert)).toEqual([false, false, false]);
    const css = readFileSync(resolve(import.meta.dirname, 'AgentPanel.css'), 'utf8');
    expect(css).toContain('.ya-chat[inert]{visibility:hidden}');
  });

  it('keeps a × slot free at its left edge, so the chip you hover widens without putting another away', () => {
    const row = document.body.appendChild(document.createElement('div'));
    row.getBoundingClientRect = () => ({ left: 100 }) as DOMRect;
    const lefts = [100, 120, 250];
    for (const left of lefts) {
      const chip = row.appendChild(document.createElement('button'));
      chip.className = 'ya-entry ya-chat';
      const x = chip.appendChild(document.createElement('span'));
      x.className = 'x';
      x.getBoundingClientRect = () => ({ width: 0 }) as DOMRect;
      chip.getBoundingClientRect = () => ({ left }) as DOMRect;
    }
    fitChips(row);
    expect([...row.children].map((c) => (c as HTMLElement).inert)).toEqual([true, false, false]);
    const all = [...row.children] as HTMLElement[];
    all[2]!.querySelector('.x')!.getBoundingClientRect = () => ({ width: X_SLOT }) as DOMRect;
    all.forEach((chip, i) => (chip.getBoundingClientRect = () => ({ left: lefts[i]! - X_SLOT }) as DOMRect));
    fitChips(row);
    expect([...row.children].map((c) => (c as HTMLElement).inert)).toEqual([true, false, false]);
    const css = readFileSync(resolve(import.meta.dirname, 'AgentPanel.css'), 'utf8');
    expect(css).not.toMatch(/\.ya-chat \.x\{[^}]*(position:absolute|gradient)/);
    expect(css).toContain('.ya-chat:is(:hover,:focus-visible){max-width:138px}');
    expect(css).toContain('.ya-chat:is(:hover,:focus-visible) .x{width:18px;margin:0 -4px 0 -2px;opacity:1}');
    expect(css).toContain('.ya-chat .x:hover{background:var(--sec-h);color:var(--text)}');
    expect(css).toMatch(/prefers-reduced-motion:reduce\)\{[^\n]*\.ya-chat,\.ya-chat \.x\{transition:none\}/);
  });
});

describe('clearing chips', () => {
  const three = () => [chat('a', 'Alpha', 1_000), chat('b', 'Bravo', 2_000), chat('c', 'Charlie', 3_000), chat('d', 'Delta', 500)];
  const titles = () => chips().map((c) => c.querySelector('.t')!.textContent);
  const lastToast = () => getUI().toasts.at(-1);
  const undo = async () => act(async () => void (await data.undo.pop()!()));
  const menuItems = () => [...document.querySelectorAll<HTMLButtonElement>('.ctxm [role=menuitem]')];
  const rightClick = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })));

  it('clears one with the × at the end of its title, leaving its slot empty, and Undo brings it back', async () => {
    data.chats = three();
    render(createElement(AgentButton));
    expect(chips()[1]!.querySelector('.x')!.getAttribute('aria-hidden')).toBe('true');
    act(() => (chips()[1]!.querySelector('.x') as HTMLElement).click());
    expect(titles()).toEqual(['Alpha', 'Charlie']);
    expect(getAgentChat()).toBeNull();
    expect(lastToast()).toMatchObject({ msg: 'Cleared', undoable: true });
    expect(data.chats).toHaveLength(4);
    await undo();
    expect(titles()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  });

  it('holds a chip cleared by the pointer in place until the pointer leaves the row, so the next one doesn\'t slide under it', async () => {
    data.chats = three();
    render(createElement(AgentButton));
    const row = document.querySelector('.ya-under')!;
    const held = () => [...row.children].map((el) => (el.classList.contains('ya-held') ? `gap ${(el as HTMLElement).style.width}` : el.querySelector('.t')?.textContent ?? 'Agent'));
    const sized = (chip: Element, width: number, x: number) => {
      chip.getBoundingClientRect = () => ({ width }) as DOMRect;
      chip.querySelector('.x')!.getBoundingClientRect = () => ({ width: x }) as DOMRect;
    };
    sized(chips()[1]!, 138, 18);
    act(() => (chips()[1]!.querySelector('.x') as HTMLElement).click());
    expect(held()).toEqual(['Alpha', 'gap 120px', 'Charlie', 'Agent']);
    sized(chips()[1]!, 120, 0);
    act(() => void chips()[1]!.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 })));
    expect(held()).toEqual(['Alpha', 'gap 120px', 'gap 120px', 'Agent']);
    await undo();
    expect(held()).toEqual(['Alpha', 'gap 120px', 'Charlie', 'Agent']);
    act(() => void row.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body })));
    expect(held()).toEqual(['Alpha', 'Charlie', 'Agent']);
    act(() => void chips()[0]!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Backspace' })));
    expect(held()).toEqual(['Charlie', 'Agent']);
    rightClick(chips()[0]!);
    act(() => menuItems()[0]!.click());
    expect(held()).toEqual(['Agent']);
    const css = readFileSync(resolve(import.meta.dirname, 'AgentPanel.css'), 'utf8');
    expect(css).toContain('.ya-held{flex:none;height:28px}');
  });

  it('closes the gap once the pointer rests on the row after a clear, so a still pointer never leaves a hole beside Agent', () => {
    vi.useFakeTimers();
    try {
      data.chats = three();
      render(createElement(AgentButton));
      const row = document.querySelector('.ya-under')!;
      const held = () => [...row.children].map((el) => (el.classList.contains('ya-held') ? 'gap' : el.querySelector('.t')?.textContent ?? 'Agent'));
      act(() => (chips()[2]!.querySelector('.x') as HTMLElement).click());
      expect(held()).toEqual(['Alpha', 'Bravo', 'gap', 'Agent']);
      act(() => void vi.advanceTimersByTime(HOLD_REST - 100));
      expect(held()).toEqual(['Alpha', 'Bravo', 'gap', 'Agent']);
      act(() => void row.dispatchEvent(new PointerEvent('pointermove', { bubbles: true })));
      act(() => void vi.advanceTimersByTime(HOLD_REST - 100));
      expect(held()).toEqual(['Alpha', 'Bravo', 'gap', 'Agent']);
      act(() => void chips()[1]!.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 })));
      act(() => void vi.advanceTimersByTime(HOLD_REST - 100));
      expect(held()).toEqual(['Alpha', 'gap', 'gap', 'Agent']);
      act(() => void vi.advanceTimersByTime(100));
      expect(held()).toEqual(['Alpha', 'Agent']);
      expect(HOLD_REST).toBeLessThanOrEqual(1000);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears one on a middle-click or ⌫, and a plain click still opens it', () => {
    data.chats = three();
    render(createElement(AgentButton));
    act(() => void chips()[0]!.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 })));
    expect(titles()).toEqual(['Bravo', 'Charlie']);
    act(() => void chips()[0]!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Backspace' })));
    expect(titles()).toEqual(['Charlie']);
    act(() => chips()[0]!.click());
    expect(getAgentChat()).toBe('c');
  });

  it('offers Clear, Clear others and Clear all on a right-click', async () => {
    data.chats = three();
    render(createElement(AgentButton));
    rightClick(chips()[1]!);
    expect(menuItems().map((b) => b.textContent)).toEqual(['Clear', 'Clear others', 'Clear all', 'Add to Favorites']);
    act(() => menuItems()[1]!.click());
    expect(titles()).toEqual(['Bravo']);
    expect(lastToast()).toMatchObject({ msg: 'Cleared 2 chats', undoable: true });
    rightClick(chips()[0]!);
    expect(menuItems().map((b) => b.textContent)).toEqual(['Clear', 'Clear all', 'Add to Favorites']);
    act(() => menuItems()[1]!.click());
    expect(titles()).toEqual([]);
    expect(document.querySelector('.ya-under')!.textContent).toBe('Agent');
    await undo();
    expect(titles()).toEqual(['Bravo']);
    await undo();
    expect(titles()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    rightClick(chips()[2]!);
    act(() => menuItems()[0]!.click());
    expect(titles()).toEqual(['Alpha', 'Bravo']);
  });

  it('keeps what you cleared across a relaunch, and brings a chip back when its chat opens in the panel', () => {
    data.chats = three();
    const stop = trackAgentChips();
    render(createElement(AgentButton));
    act(() => (chips()[2]!.querySelector('.x') as HTMLElement).click());
    expect(JSON.parse(localStorage.getItem('yoji.agentChipsCleared')!)).toEqual(['c']);
    reloadAgentChips();
    expect(clearedChips()).toEqual(['c']);
    act(() => setAgentChat('a'));
    expect(clearedChips()).toEqual(['c']);
    act(() => setAgentChat('c'));
    expect(clearedChips()).toEqual([]);
    expect(titles()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    stop();
  });
});

describe('where the button sits', () => {
  const source = new Proxy({}, { get: (_, k) => (k === 'then' || k === 'connection' || k === 'peek' ? undefined : k === 'watch' ? () => () => undefined : async () => undefined) }) as never;

  it('follows a Captain chat\'s composer, and the margin under it is the button\'s', () => {
    const captain: Captain = { id: 'hal', name: 'Halcyon', color: '#AE69B1', avatar: { emoji: '🎬' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0 };
    data.view = { captain, needs: [], crew: [], ask: null, messages: [{ id: 'm1', mine: false, at: 1, text: 'Score pass is in.' }], before: null };
    render(createElement(CaptainPane, { id: captain.id, fallback: captain, source, onChanged: () => undefined }));
    expect(document.querySelectorAll('.ag-pane > .cap-reply-beta + .ya-under > .ya-entry')).toHaveLength(1);
    const css = readFileSync(resolve(import.meta.dirname, 'AgentPanel.css'), 'utf8');
    expect(css).toContain('.ag-pane>.ibx-reply:has(+.ya-under){margin-bottom:4px}');
    expect(css).toContain('.ag-pane>.ya-under{align-self:stretch;margin:0 max(40px,calc((100% - 720px) / 2)) 8px}');
  });

  it('follows the new Capy chat composer (Captains’ +)', () => {
    const capy: AgentConnection = { id: 'c1', kind: 'capy', label: 'Capy', status: 'active', capabilities: { start: true, attachments: false, media: false, questions: true, needsYou: true, crew: false, workItems: false, cancel: false } };
    render(createElement(DraftChatPane, { agent: capy, source, onSent: () => undefined }));
    expect(document.querySelectorAll('.ag-pane > .cap-reply-beta + .ya-under > .ya-entry')).toHaveLength(1);
  });

  it('is gone from the sidebar, top and bottom', () => {
    render(createElement(Sidebar));
    expect(document.querySelector('.ya-entry, .side-agent, .ya-mk')).toBeNull();
    expect(document.querySelector('.side')!.textContent).not.toMatch(/Ask yoji|Agent\b(?!s)/);
  });
});
