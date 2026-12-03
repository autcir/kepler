import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionNotice, trayState } from './menubar';
import { Model } from './model';
import { DEFAULT_TAGS, NEUTRAL, type Session, type Task } from './types';

const tags = DEFAULT_TAGS.map((t, i) => ({ ...t, _id: `g${i}`, _creationTime: 0 }));
const S = (id: string, start: number, end: number, title = '', tag?: string): Session => ({ _id: id, _creationTime: 0, day: '2026-10-09', start, end, title, tag });
const T = (id: string, o: Partial<Task>): Task => ({
  _id: id,
  _creationTime: 0,
  num: 1,
  title: id,
  notes: '',
  status: 'todo',
  priority: 0,
  tags: [],
  length: 60,
  link: '',
  checklist: [],
  createdAt: 0,
  updatedAt: 0,
  ...o,
});
const at = (h: number, m: number) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 9, 9, h, m));
};
afterEach(() => {
  vi.useRealTimers();
});

const model = new Model({
  tasks: [
    T('Pricing FAQ accordion', { sessionId: 'now', tags: ['website'] }),
    T('Hover states for plan cards', { sessionId: 'now', tags: ['website'] }),
    T('Slack emoji pack', { sessionId: 'next', tags: ['brand'] }),
    T('Footer link cleanup', { day: '2026-10-08' }),
  ],
  sessions: [S('now', 810, 930, 'Redesign session', 'website'), S('next', 960, 1020)],
  tags,
  nextNum: 5,
});

describe('menu bar item', () => {
  it('shows the current session and its time left, with a pie of elapsed time', () => {
    at(14, 36);
    const s = trayState(model);
    expect(s.title).toBe('Redesign session · 54m left');
    expect(s.icon).toEqual({ kind: 'pie', color: 'oklch(70% .14 240)', fraction: 66 / 120 });
  });

  it('shows the next session when nothing is on', () => {
    at(15, 40);
    expect(trayState(model)).toEqual({ title: 'Next: Slack emoji pack · 4pm', icon: { kind: 'pie', color: 'oklch(70% .14 300)', fraction: 0 } });
  });

  it('falls back to the overdue count, then to nothing scheduled', () => {
    at(18, 0);
    // Today's ended sessions don't count; only the footer task, due yesterday, is overdue.
    expect(trayState(model)).toEqual({ title: '1 overdue', icon: { kind: 'glyph' } });
    const quiet = new Model({ tasks: [], sessions: [], tags, nextNum: 1 });
    expect(trayState(quiet)).toEqual({ title: 'Nothing scheduled', icon: { kind: 'glyph' } });
    expect(trayState(null).title).toBe('Nothing scheduled');
  });

  it('truncates long session names as the mockup does', () => {
    at(14, 0);
    const long = new Model({ tasks: [], sessions: [S('x', 800, 900, 'An extremely long session name for sure')], tags, nextNum: 1 });
    expect(trayState(long).title).toBe('An extremely long session… · 1h left');
  });
});

describe('session notification', () => {
  it('names the session, its time, task count and tag', () => {
    expect(sessionNotice(model, model.session('now')!)).toEqual({ title: 'Redesign session starts now', body: '1:30 – 3:30 PM · 2 tasks · website' });
    expect(sessionNotice(model, model.session('next')!)).toEqual({ title: 'Slack emoji pack starts now', body: '4:00 – 5:00 PM · brand' });
  });

  it('colors untagged sessions with the neutral coral', () => {
    const m = new Model({ tasks: [], sessions: [S('e', 600, 660)], tags, nextNum: 1 });
    expect(m.sessionColor(m.session('e')!)).toBe(NEUTRAL);
  });
});
