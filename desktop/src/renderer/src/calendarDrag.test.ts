// @vitest-environment jsdom
import { act as react, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atMinute, type ExternalEvent } from '../../shared/integrations';
import { Model } from '../../shared/model';
import { todayKey } from '../../shared/time';
import type { Session } from '../../shared/types';

vi.hoisted(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});

const day = todayKey();
const review: ExternalEvent = { _id: 'ev', title: 'Design review', start: atMinute(day, 620), end: atMinute(day, 665), allDay: false, day, endDay: day, color: '#3b82f6', account: 'mara@example.com', calendarName: 'Work', editable: false };
const standup: ExternalEvent = { ...review, _id: 'su', title: 'Team standup', start: atMinute(day, 480), end: atMinute(day, 525), editable: true };
const calendar = vi.hoisted(() => ({ events: [] as ExternalEvent[] }));

vi.mock('./data', () => ({
  act: vi.fn(() => Promise.resolve(null)),
  getModel: vi.fn(),
  useModel: vi.fn(),
  useConn: () => ({ ready: true, error: null }),
  useAgentConn: () => null,
  pushUndoStep: vi.fn(() => () => undefined),
}));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useIntegrations: () => ({ ready: true, connections: [{ provider: 'google' }] }),
  useCalendarEvents: () => calendar,
  findEvent: (id: string) => calendar.events.find((e) => e._id === id),
}));
vi.mock('./editEvents', async (original) => ({ ...(await original<typeof import('./editEvents')>()), moveEvent: vi.fn() }));
vi.mock('./actions', async (original) => ({ ...(await original<typeof import('./actions')>()), openBlockPop: vi.fn() }));

const { act, getModel, useModel } = await import('./data');
const { HOUR } = await import('./actions');
const { moveEvent } = await import('./editEvents');
const { installDrag } = await import('./drag');
const { CalendarView } = await import('./CalendarView');
const { getUI, setUI } = await import('./store');

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const session: Session = { _id: 'blk', _creationTime: 1, day, start: 8 * 60, end: 9 * 60, title: 'Launch prep' };
const useSessions = (...sessions: Session[]) => {
  const model = new Model({ tasks: [], sessions, tags: [], nextNum: 1 });
  vi.mocked(useModel).mockReturnValue(model);
  vi.mocked(getModel).mockReturnValue(model);
};

let host: HTMLDivElement, root: ReturnType<typeof createRoot>, offDrag: () => void;
const $ = (sel: string) => host.querySelector<HTMLElement>(sel);
const col = () => $(`.grid .col[data-day="${day}"]`)!;
const event = (id: string) => $(`.grid .col[data-day="${day}"] .xev[data-xid="${id}"]`)!;
const block = (id: string) => $(`.grid .col[data-day="${day}"] .blk[data-block="${id}"]`)!;
/** Minutes since midnight to a clientY on the grid; jsdom puts the column's top at 0. */
const y = (min: number) => (min / 60) * HOUR;
const pointer = (target: EventTarget, type: string, min: number) =>
  react(() => void target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 10, clientY: y(min) })));
const place = (el: HTMLElement) => `${el.style.left} | ${el.style.width}`;

beforeEach(() => {
  useSessions(session);
  calendar.events = [review];
  vi.mocked(act).mockClear();
  vi.mocked(moveEvent).mockClear();
  setUI({ page: 'cal', calView: 'week', anchor: Date.now(), sel: null, ghost: null, moving: null, lift: null, sideHidden: false });
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  offDrag = installDrag();
  react(() => root.render(createElement(CalendarView)));
  document.elementFromPoint = () => col();
});
afterEach(() => {
  offDrag();
  react(() => root.unmount());
  host.remove();
});

describe('dragging past and alongside an overlapping event', () => {
  it('keeps the other event and the dragged block in their places on every step, and lays the columns out once on drop', () => {
    const before = place(event('ev'));
    expect(before).toContain('100%');
    pointer(block('blk').querySelector('.bt')!, 'pointerdown', 8.5 * 60);
    pointer(document, 'pointermove', 8.5 * 60 + 5);
    const lifted = place(block('blk'));
    const others = new Set<string>(), mine = new Set<string>();
    for (let min = 8.5 * 60 + 5; min <= 12.5 * 60; min += 5) {
      pointer(document, 'pointermove', min);
      others.add(place(event('ev')));
      mine.add(place(block('blk')));
    }
    expect([...others]).toEqual([before]);
    expect([...mine]).toEqual([lifted]);

    pointer(document, 'pointermove', 10.5 * 60);
    const shown = getUI().moving!;
    expect(shown).toMatchObject({ day, start: 600, end: 660 });
    vi.mocked(act).mockImplementationOnce((op) => {
      if (op.kind === 'moveSession') useSessions({ ...session, day: op.day, start: op.start, end: op.end });
      return Promise.resolve(null);
    });
    pointer(document, 'pointerup', 10.5 * 60);
    expect(act).toHaveBeenLastCalledWith({ kind: 'moveSession', id: 'blk', day: shown.day, start: shown.start, end: shown.end });
    expect(place(event('ev'))).not.toBe(before);
    expect(event('ev').style.width).toContain('50%');
    expect(host.querySelector('.blk.held, .blk.lift')).toBeNull();
  });

  it('leaves a faded copy where the block was and draws the block you hold at its new time', () => {
    pointer(block('blk').querySelector('.bt')!, 'pointerdown', 8.5 * 60);
    pointer(document, 'pointermove', 11.5 * 60);
    const held = $('.blk.held')!;
    expect(held.getAttribute('data-block')).toBeNull();
    expect(held.style.top).toBe(`${y(8 * 60) + 1}px`);
    expect(block('blk').classList.contains('lift')).toBe(true);
    expect(block('blk').style.top).toBe(`${y(11 * 60) + 1}px`);
    pointer(document, 'pointerup', 11.5 * 60);
  });

  it('lines the dragged block up with the start and end of an event off the quarter hour', () => {
    pointer(block('blk').querySelector('.bt')!, 'pointerdown', 8.5 * 60);
    pointer(document, 'pointermove', 9 * 60 + 48);
    expect(getUI().moving).toMatchObject({ start: 9 * 60 + 20, end: 10 * 60 + 20 });
    pointer(document, 'pointermove', 9 * 60 + 46);
    expect(getUI().moving).toMatchObject({ start: 9 * 60 + 15, end: 10 * 60 + 15 });
    pointer(document, 'pointermove', 11 * 60 + 33);
    expect(getUI().moving).toMatchObject({ start: 11 * 60 + 5, end: 12 * 60 + 5 });
    pointer(document, 'pointerup', 11 * 60 + 33);
    expect(act).toHaveBeenLastCalledWith({ kind: 'moveSession', id: 'blk', day, start: 11 * 60 + 5, end: 12 * 60 + 5 });
  });

  it('lines a resized edge up with the event too, without the event moving', () => {
    const before = place(event('ev'));
    pointer(block('blk').querySelector('[data-edge="end"]')!, 'pointerdown', 9 * 60);
    pointer(document, 'pointermove', 10 * 60 + 18);
    expect(getUI().moving).toMatchObject({ start: 8 * 60, end: 10 * 60 + 20 });
    expect(place(event('ev'))).toBe(before);
    pointer(document, 'pointerup', 10 * 60 + 18);
    expect(act).toHaveBeenLastCalledWith({ kind: 'moveSession', id: 'blk', day, start: 8 * 60, end: 10 * 60 + 20 });
  });

  it('moves a Google event past a session without the session moving, and drops it where it showed', () => {
    calendar.events = [standup];
    useSessions({ ...session, start: 10 * 60, end: 11 * 60 });
    react(() => root.render(createElement(CalendarView)));
    const before = place(block('blk'));
    pointer(event('su'), 'pointerdown', 8 * 60 + 20);
    const seen = new Set<string>();
    for (let min = 8 * 60 + 25; min <= 12 * 60; min += 5) {
      pointer(document, 'pointermove', min);
      seen.add(place(block('blk')));
    }
    expect([...seen]).toEqual([before]);
    expect($('.xev.held')!.getAttribute('data-xid')).toBeNull();
    pointer(document, 'pointermove', 10 * 60 + 20);
    const shown = getUI().moving!;
    pointer(document, 'pointerup', 10 * 60 + 20);
    expect(moveEvent).toHaveBeenLastCalledWith(standup, shown.day, shown.start, shown.end);
    expect(shown).toMatchObject({ start: 10 * 60, end: 10 * 60 + 45 });
  });
});
