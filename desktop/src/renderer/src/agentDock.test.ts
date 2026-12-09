// @vitest-environment jsdom
// The minimized yoji Agent pills: in the window's bottom-right corner, and 8pt above a chat composer docked at the bottom
// of the page instead, so the composer's corner and the button below it stay clear. On an Agents chat, whose composer has
// the Agent row under it with the recent chats (AgentButton), the dock gives way to that row and draws nothing.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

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
});

const { AgentPill, DOCK_INSET, dockColumn, dockLift } = await import('./AgentPanel');

const VIEW = 820;
let root: Root | null = null;
let panel: HTMLElement;

const composer = (top: number, bottom: number, className = 'ibx-reply'): HTMLElement => {
  const el = document.createElement('div');
  el.className = className;
  el.getBoundingClientRect = () => ({ top, bottom, width: 600, height: bottom - top, left: 600, right: 1200, x: 600, y: top, toJSON: () => ({}) }) as DOMRect;
  return el;
};
const WIDTH = 1280;
const rect = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
const place = (el: HTMLElement, left: number, top: number, right: number, bottom: number): HTMLElement => ((el.getBoundingClientRect = () => rect(left, top, right, bottom)), el);
const dockRoom = () => document.querySelector<HTMLElement>('.ya-dock')!.style.getPropertyValue('--dock-room');
const dockBottom = () => document.querySelector<HTMLElement>('.ya-dock')!.style.getPropertyValue('--dock-bottom');
const flush = () => act(async () => { await Promise.resolve(); });

beforeEach(() => {
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: VIEW });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: WIDTH });
  panel = document.body.appendChild(document.createElement('main'));
  panel.className = 'panel';
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('the minimized dock: where it sits', () => {
  it('keeps the corner with no composer, and sits 8pt above the highest composer docked at the bottom', () => {
    expect(DOCK_INSET).toBe(8);
    expect(dockLift([], VIEW)).toBeNull();
    expect(dockLift([{ top: 700, bottom: 790, width: 550 }], VIEW)).toBe(VIEW - 700 + 8);
    expect(dockLift([{ top: 700, bottom: 790, width: 550 }, { top: 660, bottom: 790, width: 300 }], VIEW)).toBe(VIEW - 660 + 8);
  });

  it('ignores a hidden composer and an inline edit box higher up the page', () => {
    expect(dockLift([{ top: 700, bottom: 790, width: 0 }], VIEW)).toBeNull();
    expect(dockLift([{ top: 300, bottom: 380, width: 550 }], VIEW)).toBeNull();
  });

  it('moves above a chat composer when one opens, and back to the corner when it goes', async () => {
    act(() => root!.render(createElement(AgentPill)));
    expect(dockBottom()).toBe('');
    const box = composer(718, 790);
    await act(async () => void panel.appendChild(box));
    await flush();
    expect(dockBottom()).toBe(`${VIEW - 718 + 8}px`);
    await act(async () => void box.remove());
    await flush();
    expect(dockBottom()).toBe('');
  });

  it('starts above a composer that is already on the page', () => {
    panel.appendChild(composer(718, 790));
    act(() => root!.render(createElement(AgentPill)));
    expect(dockBottom()).toBe(`${VIEW - 718 + 8}px`);
  });
});

// The pills over the card gap: with In flight open beside a Captain chat, the chat's composer lifted the dock, which hangs
// off the window's corner over In flight, so the pills floated mid-card and the other tab's pill sat across the gap.
describe('the minimized dock: which card it sits in', () => {
  it('picks the innermost card or pane that reaches the window corner', () => {
    const view = rect(236, 42, 964, 812), flight = rect(972, 42, 1272, 812);
    expect(dockColumn([rect(236, 42, 1272, 812)], WIDTH, VIEW)).toBe(0);
    expect(dockColumn([view], WIDTH, VIEW)).toBe(-1);
    expect(dockColumn([view, flight], WIDTH, VIEW)).toBe(1);
    expect(dockColumn([rect(236, 42, 1272, 812), rect(236, 42, 700, 812), rect(708, 42, 1272, 812)], WIDTH, VIEW)).toBe(2);
    expect(dockColumn([rect(236, 42, 1272, 812), rect(236, 42, 1272, 400), rect(236, 408, 1272, 812)], WIDTH, VIEW)).toBe(2);
    expect(dockColumn([rect(236, 42, 1272, 400)], WIDTH, VIEW)).toBe(-1);
    expect(dockColumn([{ ...flight, width: 0 }], WIDTH, VIEW)).toBe(-1);
  });

  it('stays in In flight\'s corner, inside its width, when the composer is in the chat beside it', async () => {
    place(panel, 236, 42, 964, 812);
    const cards = document.body.appendChild(document.createElement('div'));
    cards.className = 'cards';
    cards.append(panel, place(document.createElement('aside'), 972, 42, 1272, 812));
    cards.lastElementChild!.className = 'flight';
    panel.appendChild(composer(718, 790));
    act(() => root!.render(createElement(AgentPill)));
    await flush();
    expect(dockBottom()).toBe('');
    expect(dockRoom()).toBe(`${WIDTH - 972 - 2 * 8}px`);
  });

  it('still sits above the composer of the card it is in, and keeps to that card', async () => {
    place(panel, 236, 42, 1272, 812);
    panel.appendChild(composer(718, 790));
    act(() => root!.render(createElement(AgentPill)));
    await flush();
    expect(dockBottom()).toBe(`${VIEW - 718 + 8}px`);
    expect(dockRoom()).toBe(`${WIDTH - 236 - 2 * 8}px`);
  });

  it('in a split view, only a composer in the pane under the corner lifts it', async () => {
    place(panel, 236, 42, 1272, 812);
    const split = panel.appendChild(document.createElement('div'));
    split.className = 'split on split-row';
    const left = place(split.appendChild(document.createElement('div')), 236, 42, 700, 812), right = place(split.appendChild(document.createElement('div')), 708, 42, 1272, 812);
    left.className = 'split-pane a';
    right.className = 'split-pane b';
    left.appendChild(composer(718, 790));
    act(() => root!.render(createElement(AgentPill)));
    await flush();
    expect(dockBottom()).toBe('');
    expect(dockRoom()).toBe(`${WIDTH - 708 - 2 * 8}px`);
    await act(async () => void right.appendChild(composer(700, 790)));
    await flush();
    expect(dockBottom()).toBe(`${VIEW - 700 + 8}px`);
  });
});

// The dock above an Agents chat's composer: the recent chats now sit in the Agent row under it, so the dock draws nothing
// there, in any card (In flight's corner included), and comes back once no such row is on screen.
describe('the minimized dock: giving way to the Agent row', () => {
  const agentRow = (): HTMLElement => {
    const el = document.createElement('div');
    el.className = 'ya-under';
    return el;
  };

  it('draws nothing while an Agents chat shows its Agent row, and comes back when the row goes', async () => {
    place(panel, 236, 42, 1272, 812);
    act(() => root!.render(createElement(AgentPill)));
    expect(document.querySelector('.ya-dock')).not.toBeNull();
    const box = composer(718, 790), row = agentRow();
    await act(async () => void panel.append(box, row));
    await flush();
    expect(document.querySelector('.ya-dock')).toBeNull();
    await act(async () => (box.remove(), row.remove()));
    await flush();
    expect(dockBottom()).toBe('');
  });

  it('gives way even with In flight holding the corner beside the chat', async () => {
    place(panel, 236, 42, 964, 812);
    const cards = document.body.appendChild(document.createElement('div'));
    cards.className = 'cards';
    cards.append(panel, place(document.createElement('aside'), 972, 42, 1272, 812));
    cards.lastElementChild!.className = 'flight';
    panel.append(composer(718, 790), agentRow());
    act(() => root!.render(createElement(AgentPill)));
    await flush();
    expect(document.querySelector('.ya-dock')).toBeNull();
  });

  it('still lifts above a composer with no Agent row under it, such as an Inbox reply', async () => {
    place(panel, 236, 42, 1272, 812);
    panel.appendChild(composer(718, 790));
    act(() => root!.render(createElement(AgentPill)));
    await flush();
    expect(dockBottom()).toBe(`${VIEW - 718 + 8}px`);
  });
});
