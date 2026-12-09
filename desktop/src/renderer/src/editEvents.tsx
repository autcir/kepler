// Changes to Google Calendar events from yoji: shown at once as pending edits, sent to Google through
// Convex, undoable from the toast or with ⌘Z, and put back with a short error if Google refuses.
import type { ReactNode } from 'react';
import { dayLabel, dayTime, dkey, plusDays, range, shiftDays, trunc } from '../../shared/time';
import { pushUndoStep } from './data';
import { atMinute, clearPending, eventLook, eventTitle, getIntegrationsSource, integrationError, NO_TITLE, revertPatch, setPending, type EventPatch, type ExternalEvent, type NewEvent } from './integrationsData';
import { toast } from './store';
import { t } from '../../shared/i18n';
import { tNode } from '../../shared/i18n/nodes';

export { atMinute };

/** How long a pending edit stays on screen after the write landed, while the subscription catches up. */
const SETTLE = 2500;

const fail = (e: unknown) => toast(integrationError(e), false, 'error');

/** Shows `look` on the event until `call` lands; on failure the event goes back and the error shows. */
async function write(id: string, look: Parameters<typeof setPending>[1], call: () => Promise<unknown>): Promise<boolean> {
  const seq = setPending(id, look);
  try {
    await call();
    setTimeout(() => clearPending(id, seq), SETTLE);
    return true;
  } catch (err) {
    clearPending(id, seq);
    fail(err);
    return false;
  }
}

/** Moves, resizes or renames a Google event. */
export function updateEvent(e: ExternalEvent, patch: EventPatch, msg?: ReactNode): void {
  const source = getIntegrationsSource();
  if (!source) return;
  const back = revertPatch(e, patch);
  const drop = pushUndoStep(() => write(e._id, { patch: eventLook(e, back) }, () => source.updateEvent(e._id, back)));
  if (msg) toast(msg, true);
  void write(e._id, { patch: eventLook(e, patch) }, () => source.updateEvent(e._id, patch)).then((ok) => ok || drop());
}

/** Moves a timed event to `start`–`end` minutes on `day`. */
export function moveEvent(e: ExternalEvent, day: string, start: number, end: number): void {
  updateEvent(e, { start: atMinute(day, start), end: atMinute(day, end) }, (
    <>
      {trunc(eventTitle(e.title), 26)} → <b>{dayTime(dayLabel(day), range(start, end))}</b>
    </>
  ));
}

/** Moves an all-day event so it starts on `day`, keeping its length. */
export function moveAllDay(e: ExternalEvent, day: string): void {
  updateEvent(e, { day }, (
    <>
      {trunc(eventTitle(e.title), 26)} → <b>{dayLabel(day)}</b>
    </>
  ));
}

/** Moves an event `n` days, keeping its times of day and length, or keeping it all-day. */
export function moveEventDays(e: ExternalEvent, n: number): void {
  if (e.allDay) return moveAllDay(e, plusDays(e.day, n));
  const start = new Date(shiftDays(e.start, n)), end = new Date(shiftDays(e.end, n));
  const min = (d: Date) => d.getHours() * 60 + d.getMinutes();
  updateEvent(e, { start: start.getTime(), end: end.getTime() }, (
    <>
      {trunc(eventTitle(e.title), 26)} → <b>{dayTime(dayLabel(dkey(start)), range(min(start), min(end)))}</b>
    </>
  ));
}

export function renameEvent(e: ExternalEvent, title: string): void {
  if (title.trim() === e.title.trim() || (!title.trim() && e.title === NO_TITLE)) return;
  updateEvent(e, { title });
}

async function remove(e: ExternalEvent): Promise<boolean> {
  const source = getIntegrationsSource();
  return !!source && write(e._id, { gone: true }, () => source.removeEvent(e._id));
}

/** Hides the event now; Google deletes it once the undo window has passed. */
export function deleteEvent(e: ExternalEvent): void {
  const source = getIntegrationsSource();
  if (!source) return;
  const drop = pushUndoStep(() => write(e._id, { add: e }, () => source.restoreEvent(e._id)));
  toast(tNode(t, 'calendar.toast.deleted', 'title', <b>{trunc(eventTitle(e.title), 30)}</b>), true);
  void remove(e).then((ok) => ok || drop());
}

let tmp = 0;

/** Creates a Google event; it shows at once under a temporary id. Resolves to the new event's id. */
export async function createEvent(input: NewEvent, look: Pick<ExternalEvent, 'color' | 'account' | 'calendarName'>): Promise<string | null> {
  const source = getIntegrationsSource();
  if (!source) return null;
  const id = `tmp:${++tmp}`;
  const placeholder: ExternalEvent = {
    _id: id, title: input.title.trim() || NO_TITLE, start: input.start, end: input.end, allDay: !!input.allDay,
    day: dkey(new Date(input.start)), endDay: dkey(new Date(Math.max(input.start, input.end - 1))), calendar: input.calendar, editable: false, ...look,
  };
  const seq = setPending(id, { add: placeholder });
  try {
    const created = await source.createEvent(input);
    clearPending(id, seq, { realId: created.id });
    setTimeout(() => clearPending(id), SETTLE);
    pushUndoStep(() => remove({ ...placeholder, _id: created.id }));
    return created.id;
  } catch (err) {
    clearPending(id, seq);
    fail(err);
    return null;
  }
}
