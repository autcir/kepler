import { describe, expect, it } from 'vitest';
import type { EventDetails, ExternalEvent } from '../../shared/integrations';
import { cardGuests, eventCard, eventWhen, linkLabel, placeCard, sessionCard, zoneLine, type CardTask } from './eventCard';

const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m).getTime();
const ev = (over: Partial<ExternalEvent> = {}): ExternalEvent => ({
  _id: 'e1', title: 'Quarterly planning with the design and growth teams', start: at(15, 9), end: at(15, 10), allDay: false, day: '2026-10-15', endDay: '2026-10-15',
  color: '#4285f4', account: 'mara@example.com', calendarName: 'Work', ...over,
});
const guests: EventDetails['guests'] = [
  { name: 'Noor Haddad', email: 'noor@example.com', rsvp: 'waiting' },
  { name: 'Ana Ruiz', email: 'ana@example.com', rsvp: 'no' },
  { email: 'mara@example.com', rsvp: 'yes', self: true },
  { name: 'Theo Lund', email: 'theo@example.com', rsvp: 'maybe', optional: true },
  { name: 'Kai Moreau', email: 'kai@example.com', rsvp: 'yes', organizer: true },
  { name: 'Ivy Chen', email: 'ivy@example.com', rsvp: 'yes' },
  { name: 'Sam Okafor', email: 'sam@example.com', rsvp: 'waiting' },
  { name: 'Lea Novak', email: 'lea@example.com', rsvp: 'yes' },
];
const LOCAL = 'America/New_York';

describe('event card fields', () => {
  it('shows only what the block has: no guests, organizer, notes, link, place or zone when there are none', () => {
    const f = eventCard(ev(), null, LOCAL);
    expect(f).toEqual({ title: 'Quarterly planning with the design and growth teams', color: '#4285f4', date: 'Thu, Oct 15', time: '9 AM – 10 AM', source: 'Work', sourceDetail: 'mara@example.com' });
  });

  it('keeps the whole title, and calls an untitled event "(No title)"', () => {
    const long = 'A'.repeat(300);
    expect(eventCard(ev({ title: long }), undefined, LOCAL).title).toBe(long);
    expect(eventCard(ev({ title: '' }), undefined, LOCAL).title).toBe('(No title)');
  });

  it('turns a meeting into a short, clickable link and keeps a written place apart', () => {
    const f = eventCard(ev({ meetUrl: 'https://meet.google.com/abc-defg-hij', location: 'Room 4, Level 2' }), null, LOCAL);
    expect(f.link).toEqual({ url: 'https://meet.google.com/abc-defg-hij', label: 'meet.google.com/abc-defg-hij' });
    expect(f.location).toBe('Room 4, Level 2');
  });

  it('uses a location that is only a link as the link, and never repeats it as the place', () => {
    const f = eventCard(ev({ location: 'https://example.com/standup' }), null, LOCAL);
    expect(f.link?.url).toBe('https://example.com/standup');
    expect(f.location).toBeUndefined();
    expect(eventCard(ev({ meetUrl: 'https://zoom.us/j/1', location: 'https://zoom.us/j/1' }), null, LOCAL).location).toBeUndefined();
  });

  it('lists five guests, organizer first then yes, maybe, awaiting and no, and folds the rest into +N with a tally', () => {
    const f = eventCard(ev(), { guests }, LOCAL);
    expect(f.guests?.list.map((g) => [g.name, g.rsvp])).toEqual([['Kai Moreau', 'yes'], ['You', 'yes'], ['Ivy Chen', 'yes'], ['Lea Novak', 'yes'], ['Theo Lund', 'maybe']]);
    expect(f.guests?.list[0].organizer).toBe(true);
    expect(f.guests?.list[4].optional).toBe(true);
    expect(f.guests).toMatchObject({ total: 8, more: 3, tally: '4 yes, 1 maybe, 1 no, 2 awaiting' });
    expect(f.organizer).toBeUndefined();
  });

  it('counts guests the sync left out (more than it keeps) toward +N', () => {
    expect(cardGuests(guests!.slice(0, 6), 80)).toMatchObject({ total: 80, more: 75 });
    expect(cardGuests([{ email: 'solo@example.com', rsvp: 'yes' }])).toMatchObject({ total: 1, more: 0, tally: '' });
  });

  it('names the organizer on its own line only when they are not among the guests', () => {
    expect(eventCard(ev(), { organizer: { name: 'Team calendar', email: 'team@example.com' } }, LOCAL).organizer).toBe('Team calendar');
    expect(eventCard(ev(), { organizer: { email: 'kai@example.com' }, guests }, LOCAL).organizer).toBeUndefined();
    expect(eventCard(ev(), { organizer: { email: 'kai@example.com' } }, LOCAL).organizer).toBe('kai@example.com');
    expect(eventCard(ev({ calendarName: 'Design team' }), { organizer: { name: 'Design team', email: 'team@example.com' } }, LOCAL).organizer).toBeUndefined();
  });

  it('keeps notes as they are and drops empty ones', () => {
    expect(eventCard(ev(), { description: 'Agenda\n\n• Budget' }, LOCAL).notes).toBe('Agenda\n\n• Budget');
    expect(eventCard(ev(), { description: '  \n ' }, LOCAL).notes).toBeUndefined();
  });

  it('says when you declined, and names the calendar once when it is the account itself', () => {
    const f = eventCard(ev({ status: 'declined', calendarName: 'mara@example.com' }), null, LOCAL);
    expect(f.declined).toBe(true);
    expect(f.source).toBe('mara@example.com');
    expect(f.sourceDetail).toBeUndefined();
  });
});

describe('when', () => {
  it('reads all-day, multi-day and overnight events', () => {
    expect(eventWhen(ev({ allDay: true, day: '2026-10-15', endDay: '2026-10-15', start: at(15, 0), end: at(16, 0) }))).toEqual({ date: 'Thu, Oct 15', time: 'All day' });
    expect(eventWhen(ev({ allDay: true, day: '2026-10-20', endDay: '2026-10-22', start: at(20, 0), end: at(23, 0) }))).toEqual({ date: 'Tue, Oct 20 – Thu, Oct 22', time: 'All day · 3 days' });
    expect(eventWhen(ev({ start: at(15, 22), end: at(16, 1, 30), endDay: '2026-10-16' }))).toEqual({ date: 'Thu, Oct 15 – Fri, Oct 16', time: '10 PM – 1:30 AM' });
    expect(eventWhen(ev({ start: at(15, 23), end: at(16, 0), endDay: '2026-10-15' }))).toEqual({ date: 'Thu, Oct 15', time: '11 PM – 12 AM' });
  });

  it('adds the time in the event’s own zone only when its clock differs from this Mac’s', () => {
    const e = { start: Date.parse('2026-10-15T16:00:00Z'), end: Date.parse('2026-10-15T17:00:00Z'), allDay: false };
    expect(zoneLine(e, 'Europe/London', LOCAL)).toBe('5 PM – 6 PM in London');
    expect(zoneLine(e, 'America/Los_Angeles', LOCAL)).toBe('9 AM – 10 AM in Los Angeles');
    expect(zoneLine(e, 'Asia/Calcutta', 'Asia/Kolkata')).toBeUndefined();
    expect(zoneLine(e, LOCAL, LOCAL)).toBeUndefined();
    expect(zoneLine(e, undefined, LOCAL)).toBeUndefined();
    expect(zoneLine(e, 'Not/AZone', LOCAL)).toBeUndefined();
    expect(zoneLine({ ...e, allDay: true }, 'Europe/London', LOCAL)).toBeUndefined();
    expect(eventCard(ev(e), { timeZone: 'Europe/London' }, LOCAL).zone).toBe('5 PM – 6 PM in London');
  });

  it('labels links by host and path', () => {
    expect(linkLabel('https://www.example.com/j/123?pwd=x')).toBe('example.com/j/123');
    expect(linkLabel('https://meet.google.com/')).toBe('meet.google.com');
    expect(linkLabel('not a url')).toBe('not a url');
  });
});

describe('session card fields', () => {
  const task = (n: number, over: Partial<CardTask> = {}): CardTask => ({ id: `t${n}`, code: `YJ-${n}`, title: `Task ${n}`, done: false, over: false, ...over });
  it('shows its name, when and how long, and its tasks folded after six', () => {
    const f = sessionCard({ name: 'Homepage polish', color: 'red', day: '2026-10-15', start: 9 * 60, end: 10 * 60 + 30, onGoogle: true, tasks: Array.from({ length: 8 }, (_, i) => task(i + 1, { done: i === 0 })) });
    expect(f.title).toBe('Homepage polish');
    expect(f).toMatchObject({ date: 'Thu, Oct 15', time: '9:00 – 10:30 AM', length: '1h 30m' });
    expect(f.tasks?.list.map((t) => t.code)).toEqual(['YJ-1', 'YJ-2', 'YJ-3', 'YJ-4', 'YJ-5', 'YJ-6']);
    expect(f.tasks?.more).toBe(2);
    expect(f).toMatchObject({ source: 'Kepler session', sourceDetail: 'Also on Google Calendar' });
  });

  it('leaves out a single task that is already its name, and anything it does not have', () => {
    const f = sessionCard({ name: 'Task 1', color: 'red', day: '2026-10-15', start: 600, end: 630, onGoogle: false, tasks: [task(1)] });
    expect(f).toEqual({ title: 'Task 1', color: 'red', date: 'Thu, Oct 15', time: '10:00 – 10:30 AM', length: '30m', source: 'Kepler session' });
  });
});

describe('placing the card', () => {
  const view = { width: 1200, height: 800 }, size = { width: 288, height: 300 };
  const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height });

  it('sits to the right of the block, top-aligned', () => {
    expect(placeCard(box(300, 200, 120, 60), size, view)).toEqual({ left: 428, top: 200, side: 'right' });
  });

  it('flips to the left near the right edge', () => {
    expect(placeCard(box(1000, 200, 150, 60), size, view)).toEqual({ left: 1000 - 8 - 288, top: 200, side: 'left' });
  });

  it('shifts up near the bottom edge so the whole card stays on screen', () => {
    expect(placeCard(box(300, 700, 120, 60), size, view)).toEqual({ left: 428, top: 800 - 8 - 300, side: 'right' });
    expect(placeCard(box(1000, 760, 150, 30), size, view)).toEqual({ left: 704, top: 492, side: 'left' });
  });

  it('keeps a block scrolled partly off the top inside the window', () => {
    expect(placeCard(box(300, -120, 120, 400), size, view).top).toBe(8);
  });

  it('goes below a wide block that leaves no room on either side, else above, else over it', () => {
    expect(placeCard(box(100, 200, 1000, 60), size, view)).toEqual({ left: 100, top: 268, side: 'below' });
    expect(placeCard(box(100, 600, 1000, 60), size, view)).toEqual({ left: 100, top: 600 - 8 - 300, side: 'above' });
    expect(placeCard(box(100, 100, 1000, 600), size, view)).toEqual({ left: 904, top: 100, side: 'over' });
    expect(placeCard(box(1000, 760, 190, 30), size, { width: 1200, height: 800 }).left).toBeLessThanOrEqual(1200 - 8 - 288);
  });

  it('starts a card taller than the window at the top margin', () => {
    expect(placeCard(box(300, 400, 120, 60), { width: 288, height: 900 }, view).top).toBe(8);
  });
});
