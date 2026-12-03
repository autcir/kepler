// Time in a chat, Document style: no time under each message. A divider marks where the chat picks up again after a
// quiet spell (with the day when it changed), and each message's own time sits in its hover bar or long-press menu.
import { t } from './i18n';
import { addDays, capitalize, day0, dkey, hm, monthDay, monthDayYear, weekdayName } from './time';

/** How long a chat must go quiet before the next message gets a divider. */
export const BREAK_GAP = 20 * 60_000;

/** "1:07 PM". */
export function clockTime(at: number): string {
  const d = new Date(at);
  return hm(d.getHours() * 60 + d.getMinutes());
}

/** "Today", "Yesterday", a weekday within the last week, else "Oct 12" (with the year when it isn't this one). */
export function chatDay(at: number, now: number): string {
  const d = new Date(at), today = day0(new Date(now));
  const k = dkey(d);
  if (k === dkey(today)) return t('time.today');
  if (k === dkey(addDays(today, -1))) return t('time.yesterday');
  if (d.getTime() > addDays(today, -6).getTime()) return capitalize(weekdayName(d, 'long'));
  return d.getFullYear() === today.getFullYear() ? monthDay(d) : monthDayYear(d);
}

/**
 * The divider above each message, by its time, or null. The first message always gets one, and so does any message
 * more than BREAK_GAP after the one before it. A divider names the day when it differs from the message before.
 */
export function timeBreaks(times: readonly number[], now: number): (string | null)[] {
  return times.map((at, i) => {
    const prev = i ? times[i - 1]! : undefined;
    if (prev !== undefined && at - prev <= BREAK_GAP) return null;
    const newDay = prev === undefined || dkey(new Date(prev)) !== dkey(new Date(at));
    return newDay ? `${chatDay(at, now)} ${clockTime(at)}` : clockTime(at);
  });
}
