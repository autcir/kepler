// Later, the Inbox's snooze: the times an item can come back at, and how the Later tab says when it will.
import { locale, t } from './i18n';
import { hourOpt, monthDay, weekdayName } from './time';

/** Where a day's working hours start, which Tomorrow and Next week come back at. */
const MORNING = 9;
/** Later today is this many hours from now, on the hour. */
const LATER_HOURS = 3;

/** `label` is the menu line: the choice and when it lands, the time and for Next week the weekday too. */
export interface LaterOption { id: 'today' | 'tomorrow' | 'week'; label: string; until: number }

const at = (base: Date, days: number, hour: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + days, hour).getTime();
const timeOf = (ms: number) => new Date(ms).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit', ...hourOpt() });

/**
 * Later today (three hours from now, on the hour, while that is still today), Tomorrow at 9 and Next week (Monday at 9),
 * in local time.
 */
export function laterOptions(now = Date.now()): LaterOption[] {
  const d = new Date(now);
  const today = new Date(now + LATER_HOURS * 3_600_000);
  today.setMinutes(0, 0, 0);
  const tomorrow = at(d, 1, MORNING), week = at(d, ((8 - d.getDay()) % 7) || 7, MORNING);
  const options: LaterOption[] = [];
  if (today.getDate() === d.getDate()) options.push({ id: 'today', label: t('inbox.later.today', { time: timeOf(today.getTime()) }), until: today.getTime() });
  options.push({ id: 'tomorrow', label: t('inbox.later.tomorrow', { time: timeOf(tomorrow) }), until: tomorrow });
  options.push({ id: 'week', label: t('inbox.later.week', { day: weekdayName(new Date(week)), time: timeOf(week) }), until: week });
  return options;
}

/** When a snoozed item comes back, short: "3:00 PM" today, "Tomorrow 9:00 AM", "Mon 9:00 AM" within a week, else "Dec 4". */
export function laterLabel(until: number, now = Date.now()): string {
  const d = new Date(until), n = new Date(now);
  const time = timeOf(until);
  const days = Math.round((at(d, 0, 0) - at(n, 0, 0)) / 86_400_000);
  if (days <= 0) return time;
  if (days === 1) return t('inbox.later.tomorrowAt', { time });
  if (days < 7) return weekdayName(d) + ' ' + time;
  return monthDay(d);
}
