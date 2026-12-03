// @vitest-environment jsdom
import { act as react, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventDetails, ExternalEvent } from '../../shared/integrations';
import { Model } from '../../shared/model';
import { todayKey } from '../../shared/time';
import type { Session, Task } from '../../shared/types';

vi.hoisted(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});

const day = todayKey();
const at = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.getTime(); };
const gEvent = (id: string, title: string, h: number, extra: Partial<ExternalEvent> = {}): ExternalEvent => ({ _id: id, title, start: at(h), end: at(h + 1), allDay: false, day, endDay: day, color: '#4285f4', account: 'mara@example.com', calendarName: 'Work', ...extra });
const events = [gEvent('g1', 'Weekly product sync with design, growth and the platform team', 9, { meetUrl: 'https://meet.google.com/abc-defg-hij' }), gEvent('g2', 'Lunch', 13)];
const details: Record<string, EventDetails> = { g1: { description: 'Agenda: launch checklist', guests: [{ name: 'Kai Moreau', email: 'kai@example.com', rsvp: 'yes', organizer: true }, { email: 'mara@example.com', rsvp: 'waiting', self: true }] } };
const asked: (string | null)[] = [];

vi.mock('./data', () => ({ act: vi.fn(() => Promise.resolve(null)), getModel: vi.fn(), useModel: vi.fn(), useConn: () => ({ ready: true, error: null }), useAgentConn: () => null }));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useIntegrations: () => ({ ready: true, connections: [{ provider: 'google' }] }),
  useCalendarEvents: () => ({ events }),
  useEventDetails: (id: string | null) => {
    asked.push(id);
    return id ? details[id] ?? null : undefined;
  },
}));

const { getModel, useModel } = await import('./data');
const { installDrag } = await import('./drag');
const { CalendarView } = await import('./CalendarView');
const { CARD_DELAY, CARD_GRACE, CARD_WARM } = await import('./eventCard');
const { pushLayer, setUI } = await import('./store');

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const base = { _creationTime: 1, notes: '', priority: 0, tags: [], length: 60, link: '', checklist: [], createdAt: 1, updatedAt: 1, status: 'todo' as const };
const tasks: Task[] = [{ ...base, _id: 't1', num: 7, title: 'Write the launch post', sessionId: 's1' }, { ...base, _id: 't2', num: 8, title: 'Pick the hero image', sessionId: 's1', status: 'done' }];
const session: Session = { _id: 's1', _creationTime: 1, day, start: 15 * 60, end: 16 * 60 + 30, title: 'Launch prep' };
const model = new Model({ tasks, sessions: [session], tags: [], nextNum: 9 });

let host: HTMLDivElement, root: ReturnType<typeof createRoot>, offDrag: () => void;
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const card = () => $('#cal-card');
const xev = (id: string) => $(`.col[data-day="${day}"] .xev[data-xid="${id}"]`)!;
const blk = () => $(`.col[data-day="${day}"] .blk[data-block="s1"]`)!;
const grid = () => $(`.col[data-day="${day}"]`)!;
const fire = (target: EventTarget, type: string, init: MouseEventInit = {}) => react(() => void target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init })));
const hover = (el: HTMLElement, from: EventTarget | null = grid()) => {
  if (from) fire(from, 'pointerout', { relatedTarget: el });
  fire(el, 'pointerover', { relatedTarget: from });
};
const unhover = (el: HTMLElement, to: EventTarget = grid()) => {
  fire(el, 'pointerout', { relatedTarget: to });
  fire(to, 'pointerover', { relatedTarget: el });
};
const wait = (ms: number) => react(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.mocked(useModel).mockReturnValue(model);
  vi.mocked(getModel).mockReturnValue(model);
  setUI({ page: 'cal', calView: 'week', anchor: Date.now(), sel: null, ghost: null, moving: null, lift: null, pill: null, layers: [] });
  delete document.documentElement.dataset.input;
  asked.length = 0;
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  offDrag = installDrag();
  react(() => root.render(createElement(CalendarView)));
});
afterEach(() => {
  offDrag();
  react(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('calendar hover card', () => {
  it('shows a Google event’s full details once the pointer rests, and asks Convex for them as the hover starts', () => {
    hover(xev('g1'));
    expect(asked).toContain('g1');
    wait(CARD_DELAY - 1);
    expect(card()).toBeNull();
    wait(1);
    expect(card()!.textContent).toContain('Weekly product sync with design, growth and the platform team');
    expect(card()!.textContent).toContain('meet.google.com/abc-defg-hij');
    expect(card()!.textContent).toContain('2 guests');
    expect(card()!.textContent).toContain('Kai Moreau');
    expect(card()!.textContent).toContain('Agenda: launch checklist');
    expect(card()!.textContent).toContain('mara@example.com');
    expect(xev('g1').getAttribute('aria-describedby')).toBe('cal-card');
  });

  it('shows a session’s name, time and tasks', () => {
    hover(blk());
    wait(CARD_DELAY);
    expect(card()!.textContent).toContain('Launch prep');
    expect(card()!.textContent).toContain('3:00 – 4:30 PM · 1h 30m');
    expect(card()!.textContent).toContain('YJ-7Write the launch post');
    expect(card()!.querySelector('.cal-card-tasks li.done')!.textContent).toContain('Pick the hero image');
    expect(card()!.textContent).toContain('Kepler session');
  });

  it('does not show for a block the pointer only passes over', () => {
    hover(xev('g1'));
    wait(200);
    unhover(xev('g1'));
    hover(xev('g2'));
    wait(200);
    unhover(xev('g2'));
    wait(CARD_DELAY);
    expect(card()).toBeNull();
  });

  it('moves straight to the next block without hiding, and stays while the pointer crosses onto the card', () => {
    hover(xev('g1'));
    wait(CARD_DELAY);
    const first = card();
    hover(blk(), xev('g1'));
    expect(card()).toBe(first);
    expect(card()!.textContent).toContain('Launch prep');
    fire(blk(), 'pointerout', { relatedTarget: card() });
    wait(CARD_GRACE * 3);
    expect(card()).not.toBeNull();
    fire(card()!, 'pointerout', { relatedTarget: grid() });
    wait(CARD_GRACE);
    expect(card()).toBeNull();
  });

  it('after crossing empty grid, the next block’s card shows at once, and only while the card is still warm', () => {
    hover(xev('g1'));
    wait(CARD_DELAY);
    unhover(xev('g1'));
    wait(CARD_GRACE);
    expect(card()).toBeNull();
    hover(blk());
    expect(card()!.textContent).toContain('Launch prep');
    unhover(blk());
    wait(CARD_GRACE + CARD_WARM);
    hover(xev('g2'));
    expect(card()).toBeNull();
    wait(CARD_DELAY);
    expect(card()!.textContent).toContain('Lunch');
  });

  it('hides a short moment after the pointer leaves for empty grid', () => {
    hover(xev('g2'));
    wait(CARD_DELAY);
    unhover(xev('g2'));
    expect(card()).not.toBeNull();
    wait(CARD_GRACE);
    expect(card()).toBeNull();
  });

  it.each([
    ['Esc', () => react(() => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))],
    ['a scroll', () => react(() => void $('.scroll')!.dispatchEvent(new Event('scroll')))],
    ['window blur', () => react(() => void window.dispatchEvent(new Event('blur')))],
    ['a click', () => fire(xev('g2'), 'pointerdown', { button: 0, buttons: 1 })],
  ])('hides on %s', (_, act) => {
    hover(xev('g1'));
    wait(CARD_DELAY);
    expect(card()).not.toBeNull();
    act();
    expect(card()).toBeNull();
  });

  it('never shows while a block is dragged or resized, or over the session popover', () => {
    hover(blk());
    wait(CARD_DELAY);
    fire(blk().querySelector('.bt')!, 'pointerdown', { button: 0, buttons: 1, clientY: 100 });
    expect(card()).toBeNull();
    react(() => setUI({ moving: { id: 's1', day, start: 16 * 60, end: 17 * 60 + 30 }, lift: 's1' }));
    fire(xev('g2'), 'pointerover', { buttons: 1 });
    wait(CARD_DELAY * 2);
    expect(card()).toBeNull();
    react(() => setUI({ moving: null, lift: null }));

    react(() => void pushLayer({ kind: 'popover', type: 'bpop', id: 's1' }));
    hover(xev('g1'));
    wait(CARD_DELAY * 2);
    expect(card()).toBeNull();
  });

  it('closes when a drag or popover starts while the card is up', () => {
    hover(xev('g1'));
    wait(CARD_DELAY);
    react(() => setUI({ ghost: { day, start: 600, end: 660, label: 'New session', c: 'red' } }));
    expect(card()).toBeNull();
  });

  it('shows for keyboard focus but not for a click’s focus', () => {
    document.documentElement.dataset.input = 'pointer';
    react(() => xev('g2').focus());
    wait(CARD_DELAY);
    expect(card()).toBeNull();
    react(() => xev('g2').blur());

    document.documentElement.dataset.input = 'key';
    react(() => xev('g1').focus());
    wait(CARD_DELAY);
    expect(card()!.textContent).toContain('Weekly product sync');
    react(() => blk().focus());
    expect(card()!.textContent).toContain('Launch prep');
  });
});
