// The calendar's hover card: which fields it shows for a Google event or a yoji session, and where it sits on screen.
// Pure, so both the field rules and the placement are tested without a DOM (eventCard.test.ts).
import { eventDate, eventTime, eventTitle, type EventDetails, type EventGuest, type ExternalEvent } from '../../shared/integrations';
import { t, type Key } from '../../shared/i18n';
import { dur, longDate, range, blockTime } from '../../shared/time';

/** How long the pointer (or keyboard focus) rests on a block before its card shows. */
export const CARD_DELAY = 450;
/** How long a card stays after the pointer leaves its block, so it can move onto the card or on to the next block. */
export const CARD_GRACE = 150;
/** For this long after a card hides because the pointer left, the next block's card shows at once, so gliding across the grid doesn't wait again. */
export const CARD_WARM = 600;
/** Guests listed before the rest fold into "+N". */
export const CARD_GUESTS = 5;
/** A session's tasks listed before the rest fold into "+N". */
export const CARD_TASKS = 6;

export interface CardGuest { key: string; name: string; rsvp: EventGuest['rsvp']; organizer?: boolean; optional?: boolean }
export interface CardTask { id: string; code: string; title: string; done: boolean; over: boolean }
export interface CardFields {
  title: string;
  color: string;
  /** "Mon, Nov 23", or both days for an event that spans days. */
  date: string;
  /** "10 AM – 11:30 AM", "All day", or "All day · 3 days". */
  time: string;
  /** A session's length, "1h 30m". */
  length?: string;
  /** The event's time in its own zone, only when that zone isn't this Mac's. */
  zone?: string;
  /** A meeting link (or a location that is a link), clickable and copyable. */
  link?: { url: string; label: string };
  location?: string;
  guests?: { list: CardGuest[]; more: number; total: number; tally: string };
  /** Who organized it, when that isn't you, isn't already first among the guests and isn't the calendar itself. */
  organizer?: string;
  notes?: string;
  tasks?: { list: CardTask[]; more: number };
  /** Where it's from: the calendar, or yoji for a session. */
  source: string;
  sourceDetail?: string;
  declined?: boolean;
}

const URL_ONLY = /^https?:\/\/\S+$/i;

/** A link as a short label: its host and path, without the scheme, query or a trailing slash. */
export function linkLabel(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')}`;
  } catch {
    return url;
  }
}

/**
 * The date row and the time row: "Wed, Oct 15" and "9 AM – 10 AM"; an all-day event reads "All day", or "All day · 3 days"
 * across days; a timed event that crosses midnight names both days ("Thu, Oct 15 – Fri, Oct 16", "10 PM – 1:30 AM").
 */
export function eventWhen(e: Pick<ExternalEvent, 'start' | 'end' | 'allDay' | 'day' | 'endDay'>): { date: string; time: string } {
  if (!e.allDay) return { date: eventDate(e), time: eventTime(e) };
  const days = Math.round((Date.parse(e.endDay) - Date.parse(e.day)) / 86_400_000) + 1;
  return { date: eventDate(e), time: days > 1 ? t('calendar.card.allDayDays', { count: days }) : t('calendar.allDay') };
}

/** Minutes from midnight of `ms` in `zone`, or null when the zone is unknown. */
function minutesIn(ms: number, zone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(ms);
    const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? NaN);
    const m = n('hour') * 60 + n('minute');
    return Number.isFinite(m) ? m : null;
  } catch {
    return null;
  }
}

/** "6 PM – 7 PM in London" when the event keeps its own zone and that zone's clock differs from `local`'s; undefined otherwise. */
export function zoneLine(e: Pick<ExternalEvent, 'start' | 'end' | 'allDay'>, zone: string | undefined, local: string): string | undefined {
  if (!zone || e.allDay || zone === local) return undefined;
  const s = minutesIn(e.start, zone), en = minutesIn(e.end, zone);
  if (s === null || en === null || s === minutesIn(e.start, local)) return undefined;
  return t('calendar.card.zone', { range: `${blockTime(s)} – ${blockTime(en)}`, place: zone.split('/').pop()!.replace(/_/g, ' ') });
}

const RSVP_ORDER: Record<EventGuest['rsvp'], number> = { yes: 0, maybe: 1, waiting: 2, no: 3 };
const RSVP_TALLY: Record<EventGuest['rsvp'], Key> = { yes: 'calendar.card.tallyYes', maybe: 'calendar.card.tallyMaybe', no: 'calendar.card.tallyNo', waiting: 'calendar.card.tallyAwaiting' };

/**
 * The guests as the card lists them: the organizer first, then yes, maybe, awaiting and no, each in Google's order; you
 * show as "You". The first `max` are listed and the rest count as `more`; `tally` counts the answers the sync kept.
 */
export function cardGuests(guests: readonly EventGuest[], total = guests.length, max = CARD_GUESTS): NonNullable<CardFields['guests']> {
  const sorted = guests
    .map((g, i) => ({ g, i }))
    .sort((a, b) => Number(!!b.g.organizer) - Number(!!a.g.organizer) || RSVP_ORDER[a.g.rsvp] - RSVP_ORDER[b.g.rsvp] || a.i - b.i)
    .map(({ g, i }): CardGuest => ({
      key: g.email ?? `${i}`,
      name: g.self ? t('calendar.card.you') : g.name ?? g.email ?? t('calendar.card.guest'),
      rsvp: g.rsvp,
      ...(g.organizer ? { organizer: true } : {}),
      ...(g.optional ? { optional: true } : {}),
    }));
  const counts = (['yes', 'maybe', 'no', 'waiting'] as const).map((r) => [r, guests.filter((g) => g.rsvp === r).length] as const).filter(([, n]) => n);
  const all = Math.max(total, guests.length);
  return {
    list: sorted.slice(0, max),
    more: all - Math.min(max, sorted.length),
    total: all,
    tally: all > 1 ? counts.map(([r, n]) => t(RSVP_TALLY[r], { count: n })).join(t('calendar.card.listSep')) : '',
  };
}

/** A Google event's card, with only the fields it has. `details` is events:details (undefined while it loads); `local` is this Mac's zone. */
export function eventCard(e: ExternalEvent, details: EventDetails | null | undefined, local: string): CardFields {
  const d = details ?? {};
  const location = e.location?.trim();
  const linkUrl = e.meetUrl ?? (location && URL_ONLY.test(location) ? location : undefined);
  const zone = zoneLine(e, d.timeZone, local);
  const notes = d.description?.trim();
  const organizer = d.organizer && !d.guests?.some((g) => g.organizer) ? d.organizer.name ?? d.organizer.email : undefined;
  return {
    title: eventTitle(e.title),
    color: e.color,
    ...eventWhen(e),
    ...(zone ? { zone } : {}),
    ...(linkUrl ? { link: { url: linkUrl, label: linkLabel(linkUrl) } } : {}),
    ...(location && location !== linkUrl && !URL_ONLY.test(location) ? { location } : {}),
    ...(d.guests?.length ? { guests: cardGuests(d.guests, d.guestCount) } : {}),
    ...(organizer && organizer !== e.calendarName ? { organizer } : {}),
    ...(notes ? { notes } : {}),
    source: e.calendarName,
    ...(e.account && e.account !== e.calendarName ? { sourceDetail: e.account } : {}),
    ...(e.status === 'declined' ? { declined: true } : {}),
  };
}

export interface SessionInput { name: string; color: string; day: string; start: number; end: number; tasks: readonly CardTask[]; onGoogle: boolean }

/** A yoji session's card: its full name, its day, time and length, its tasks (unless its one task is its name) and where it shows. */
export function sessionCard(s: SessionInput): CardFields {
  const tasks = s.tasks.length === 1 && s.tasks[0].title === s.name ? [] : s.tasks;
  return {
    title: s.name,
    color: s.color,
    date: longDate(s.day),
    time: range(s.start, s.end),
    length: dur(s.end - s.start),
    ...(tasks.length ? { tasks: { list: tasks.slice(0, CARD_TASKS), more: Math.max(0, tasks.length - CARD_TASKS) } } : {}),
    source: t('calendar.card.yojiSession'),
    ...(s.onGoogle ? { sourceDetail: t('calendar.card.alsoOnGoogle') } : {}),
  };
}

export interface Box { left: number; top: number; right: number; bottom: number }
export type Side = 'right' | 'left' | 'below' | 'above' | 'over';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));

/**
 * Where a card of `size` goes beside `anchor` in a `view`-sized window: to its right, else its left, top-aligned with it;
 * when neither side fits (a wide block in Day view), below it, else above; when nothing fits, over the side with more
 * room. The card always stays `margin` inside the window, and a card taller than the window starts at its top.
 */
export function placeCard(anchor: Box, size: { width: number; height: number }, view: { width: number; height: number }, gap = 8, margin = 8): { left: number; top: number; side: Side } {
  const { width: w, height: h } = size;
  const top = clamp(anchor.top, margin, Math.max(margin, view.height - margin - h));
  if (anchor.right + gap + w <= view.width - margin) return { left: anchor.right + gap, top, side: 'right' };
  if (anchor.left - gap - w >= margin) return { left: anchor.left - gap - w, top, side: 'left' };
  const left = clamp(anchor.left, margin, Math.max(margin, view.width - margin - w));
  if (anchor.bottom + gap + h <= view.height - margin) return { left, top: anchor.bottom + gap, side: 'below' };
  if (anchor.top - gap - h >= margin) return { left, top: anchor.top - gap - h, side: 'above' };
  return { left: view.width - anchor.right >= anchor.left ? Math.max(margin, view.width - margin - w) : margin, top, side: 'over' };
}
