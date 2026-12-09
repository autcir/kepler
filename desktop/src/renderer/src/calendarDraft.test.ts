// @vitest-environment jsdom
import { act as react, createElement, Fragment } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Model } from '../../shared/model';
import { todayKey } from '../../shared/time';
import type { Session } from '../../shared/types';

vi.hoisted(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});

vi.mock('./data', () => ({
  act: vi.fn(() => Promise.resolve(null)),
  run: vi.fn(() => Promise.resolve(null)),
  getModel: vi.fn(),
  useModel: vi.fn(),
  useConn: () => ({ ready: true, error: null }),
  useAgentConn: () => null,
}));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useCaptains: () => ({ captains: [] }),
  useInboxUnread: () => 0,
  useIntegrations: () => ({ ready: true, connections: [{ provider: 'google' }] }),
  useCalendarEvents: () => ({ events: [] }),
}));
vi.mock('./agentsUi', async (original) => ({ ...(await original<typeof import('./agentsUi')>()), useAgents: () => ({ chats: [], needsYou: 0 }) }));
vi.mock('./sideFit', () => ({ useSideFit: () => undefined }));
vi.mock('./layers/CalendarChoice', () => ({ CalendarChoice: () => null }));

const { act, run, getModel, useModel } = await import('./data');
const { HOUR, newBlock, openBlockPop } = await import('./actions');
const { installDrag } = await import('./drag');
const { installKeyboard } = await import('./keyboard');
const { CalendarView } = await import('./CalendarView');
const { Layers } = await import('./layers/Layers');
const { getUI, setUI } = await import('./store');

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const day = todayKey();
const existing: Session = { _id: 'blk', _creationTime: 1, day, start: 9 * 60, end: 10 * 60, title: 'Standup' };
const draft: Session = { _id: 'new', _creationTime: 2, day, start: 12 * 60, end: 13 * 60, title: '', draft: true };
const model = new Model({ tasks: [], sessions: [existing, draft], tags: [], nextNum: 1 });

let host: HTMLDivElement, root: ReturnType<typeof createRoot>, off: (() => void)[];
const $ = (sel: string) => host.querySelector<HTMLElement>(sel);
const blockOf = (id: string) => $(`.grid .col[data-day="${day}"] .blk[data-block="${id}"]`)!;
const pointer = (target: EventTarget, type: string, minutes: number) =>
  react(() => void target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 10, clientY: (minutes / 60) * HOUR })));
const drag = (target: Element, from: number, to: number, end = true) => {
  pointer(target, 'pointerdown', from);
  pointer(document, 'pointermove', to);
  if (end) pointer(document, 'pointerup', to);
};
const popOpen = () => getUI().layers.some((l) => l.type === 'bpop');
const times = () => [...host.querySelectorAll('.bpop .bp-tv')].map((e) => e.textContent);
const deleted = () => vi.mocked(run).mock.calls.some(([op]) => op.kind === 'deleteSession');
const kept = () => vi.mocked(run).mock.calls.filter(([op]) => op.kind === 'keepSession').map(([op]) => op);
const createDraft = async () => {
  vi.mocked(act).mockResolvedValueOnce({ sessionId: 'new', undo: [] } as never);
  await react(async () => {
    await newBlock(day, 12 * 60, 13 * 60);
  });
};

beforeEach(() => {
  vi.mocked(useModel).mockReturnValue(model);
  vi.mocked(getModel).mockReturnValue(model);
  vi.mocked(act).mockClear();
  vi.mocked(run).mockClear();
  setUI({ page: 'cal', calView: 'week', anchor: Date.now(), sel: null, ghost: null, moving: null, lift: null, layers: [] });
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  off = [installDrag(), installKeyboard()];
  react(() => root.render(createElement(Fragment, null, createElement(CalendarView), createElement(Layers))));
  document.elementFromPoint = () => $(`.grid .col[data-day="${day}"]`);
});
afterEach(() => {
  react(() => setUI({ layers: [] }));
  for (const f of off) f();
  react(() => root.unmount());
  host.remove();
});

describe('a new session while its popover is open', () => {
  it('keeps the session and popover while you drag its bottom edge, and the popover times follow the drag', async () => {
    await createDraft();
    expect(popOpen()).toBe(true);
    expect(times()).toEqual(['12 PM', '1 PM', '1h']);

    drag(blockOf('new').querySelector('[data-edge="end"]')!, 13 * 60, 14 * 60 + 30, false);
    expect(popOpen()).toBe(true);
    expect(times()).toEqual(['12 PM', '2:30 PM', '2h 30m']);

    pointer(document, 'pointerup', 14 * 60 + 30);
    expect(act).toHaveBeenLastCalledWith({ kind: 'moveSession', id: 'new', day, start: 12 * 60, end: 14 * 60 + 30 });
    expect(popOpen()).toBe(true);
    expect(deleted()).toBe(false);
  });

  it('keeps it while you drag its top edge or the whole block', async () => {
    await createDraft();
    drag(blockOf('new').querySelector('[data-edge="start"]')!, 12 * 60, 11 * 60, false);
    expect(times()).toEqual(['11 AM', '1 PM', '2h']);
    pointer(document, 'pointerup', 11 * 60);
    expect(act).toHaveBeenLastCalledWith({ kind: 'moveSession', id: 'new', day, start: 11 * 60, end: 13 * 60 });

    drag(blockOf('new').querySelector('.bt')!, 12 * 60 + 30, 15 * 60 + 30, false);
    expect(times()).toEqual(['3 PM', '4 PM', '1h']);
    pointer(document, 'pointerup', 15 * 60 + 30);
    expect(popOpen()).toBe(true);
    expect(deleted()).toBe(false);
  });

  it('keeps its popover when you click the block without dragging', async () => {
    await createDraft();
    pointer(blockOf('new'), 'pointerdown', 12 * 60 + 30);
    pointer(document, 'pointerup', 12 * 60 + 30);
    expect(popOpen()).toBe(true);
    expect(deleted()).toBe(false);
  });

  it('still cancels an untouched draft on an outside click, and on Esc', async () => {
    await createDraft();
    pointer(document.body, 'pointerdown', 0);
    expect(popOpen()).toBe(false);
    expect(run).toHaveBeenCalledWith({ kind: 'deleteSession', id: 'new' });

    vi.mocked(run).mockClear();
    await createDraft();
    react(() => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    expect(popOpen()).toBe(false);
    expect(run).toHaveBeenCalledWith({ kind: 'deleteSession', id: 'new' });
  });

  it('keeps a resized draft, untitled, when you click outside', async () => {
    await createDraft();
    drag(blockOf('new').querySelector('[data-edge="end"]')!, 13 * 60, 14 * 60);
    pointer(document.body, 'pointerdown', 0);
    expect(popOpen()).toBe(false);
    expect(deleted()).toBe(false);
  });

  it('keeps a draft retimed in the popover when you click outside', async () => {
    await createDraft();
    react(() => host.querySelector<HTMLElement>('.bpop [aria-label^="End time"]')!.click());
    const input = host.querySelector<HTMLInputElement>('.bpop input[aria-label="End time"]')!;
    react(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '2pm');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    react(() => void input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
    expect(act).toHaveBeenLastCalledWith({ kind: 'moveSession', id: 'new', day, start: 12 * 60, end: 14 * 60 }, expect.anything());
    pointer(document.body, 'pointerdown', 0);
    expect(deleted()).toBe(false);
  });
});

describe('an existing session', () => {
  it('still closes its popover when you drag it, and moves as before', () => {
    react(() => openBlockPop('blk'));
    expect(popOpen()).toBe(true);
    drag(blockOf('blk').querySelector('.bt')!, 9 * 60 + 30, 10 * 60 + 30);
    expect(popOpen()).toBe(false);
    expect(act).toHaveBeenLastCalledWith({ kind: 'moveSession', id: 'blk', day, start: 10 * 60, end: 11 * 60 });
  });
});

describe('a new session and Google Calendar', () => {
  it('is created as a draft, which Convex keeps off Google', async () => {
    await createDraft();
    expect(act).toHaveBeenCalledWith({ kind: 'createSession', day, start: 12 * 60, end: 13 * 60, draft: true });
    expect(kept()).toEqual([]);
  });

  it('is kept, and so synced, when its popover closes after a resize', async () => {
    await createDraft();
    drag(blockOf('new').querySelector('[data-edge="end"]')!, 13 * 60, 14 * 60);
    expect(kept()).toEqual([]);
    pointer(document.body, 'pointerdown', 0);
    expect(kept()).toEqual([{ kind: 'keepSession', id: 'new' }]);
    expect(deleted()).toBe(false);
  });

  it('is kept when its popover closes after you name it', async () => {
    await createDraft();
    const named = new Model({ tasks: [], sessions: [existing, { ...draft, title: 'Design review' }], tags: [], nextNum: 1 });
    vi.mocked(useModel).mockReturnValue(named);
    vi.mocked(getModel).mockReturnValue(named);
    react(() => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    expect(popOpen()).toBe(false);
    expect(kept()).toEqual([{ kind: 'keepSession', id: 'new' }]);
    expect(deleted()).toBe(false);
  });

  it('is never kept when it is discarded untouched', async () => {
    await createDraft();
    pointer(document.body, 'pointerdown', 0);
    expect(run).toHaveBeenCalledWith({ kind: 'deleteSession', id: 'new' });
    expect(kept()).toEqual([]);
  });

  it('leaves an existing session alone when its popover closes', () => {
    react(() => openBlockPop('blk'));
    pointer(document.body, 'pointerdown', 0);
    expect(popOpen()).toBe(false);
    expect(vi.mocked(run).mock.calls).toEqual([]);
  });
});
