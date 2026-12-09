// Google Calendar events in the calendar: blocks inside a day column, chips in the all-day row, and a
// small popover with the details. Events on calendars yoji may edit can be dragged, resized, renamed
// and deleted; the rest are read-only.
import { hm } from '../../shared/time';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as KeyEvent, type ReactElement, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Placed } from '../../shared/layout';
import { justDragged, startAllDayDrag } from './drag';
import { atMinute, deleteEvent, renameEvent, updateEvent } from './editEvents';
import { allDayForDay, eventDate, eventTime, eventTitle, findEvent, NO_TITLE, openExternal, type DayEvent, type ExternalEvent } from './integrationsData';
import { ProviderGlyph } from './layers/SettingsIntegrations';
import { openMenu } from './actions';
import { I } from './icons';
import { topLayer, useUI } from './store';
import { t as tr } from '../../shared/i18n';
import { useT } from '../../shared/i18n/react';
import './ExternalEvents.css';

type Open = { id: string; rect: DOMRect; focus?: boolean } | null;

/** Keeps a click on an event from starting a new session on the grid underneath. */
const stop = (ev: SyntheticEvent) => ev.stopPropagation();

/** Enter or Space on an event you reached with Tab opens its popover, as a click does. */
const openByKey = (ev: KeyEvent<HTMLElement>, open: () => void) => {
  if ((ev.key !== 'Enter' && ev.key !== ' ') || ev.target !== ev.currentTarget || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  ev.preventDefault();
  ev.stopPropagation();
  open();
};

/* ---------- opening an event from elsewhere (a session turned into a Google event) ---------- */

let request: { id: string; focus: boolean } | null = null;
const requestListeners = new Set<() => void>();
const getRequest = () => request;
const subscribeRequest = (l: () => void) => {
  requestListeners.add(l);
  return () => requestListeners.delete(l);
};
const setRequest = (next: typeof request) => {
  request = next;
  requestListeners.forEach((l) => l());
};

/** Opens the event's popover once it is on screen; `focus` puts the cursor in its title. */
export function openEvent(id: string, focus = false): void {
  setRequest({ id, focus });
}

/* ---------- right-click menu ---------- */

export function eventMenu(ev: { preventDefault(): void; stopPropagation(): void; clientX: number; clientY: number }, e: ExternalEvent, show: (focus: boolean) => void): void {
  ev.preventDefault();
  ev.stopPropagation();
  const items = [
    e.editable ? { label: tr('settings.rename'), icon: I.compose, run: () => show(true) } : { label: tr('calendar.event.details'), icon: I.compose, run: () => show(false) },
    ...(e.meetUrl ? [{ label: tr('calendar.event.join'), icon: video, run: () => openExternal(e.meetUrl!) }] : []),
    ...(e.url ? [{ label: tr('calendar.event.openGoogle'), icon: I.link, run: () => openExternal(e.url!) }] : []),
    ...(e.editable ? [{ label: tr('calendar.event.delete'), icon: I.x, sec: '', run: () => deleteEvent(e) }] : []),
  ];
  openMenu({
    placeholder: '',
    bare: true,
    anchor: { left: Math.min(ev.clientX, window.innerWidth - 268), top: Math.min(ev.clientY, window.innerHeight - 64 - items.length * 34) },
    items: (q) => items.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase())),
  });
}

/* ---------- Backspace or Delete on a hovered event ---------- */

let keyUsers = 0;
function onKey(ev: KeyboardEvent) {
  if ((ev.key !== 'Backspace' && ev.key !== 'Delete') || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey) return;
  if ((ev.target as Element | null)?.closest?.('input,textarea,select,[contenteditable]') || topLayer()?.kind === 'modal') return;
  const hovered = [...document.querySelectorAll<HTMLElement>('.xev:hover, .xad:hover, .mv-ev[data-xid]:hover')].pop();
  const e = hovered && findEvent(hovered.dataset.xid ?? '');
  if (!e?.editable) return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  if (!ev.repeat) deleteEvent(e);
}
export function useDeleteKey(): void {
  useEffect(() => {
    if (!keyUsers++) document.addEventListener('keydown', onKey, true);
    return () => {
      if (!--keyUsers) document.removeEventListener('keydown', onKey, true);
    };
  }, []);
}

/** Single-day timed events on editable calendars move and resize like sessions. */
const draggable = (e: ExternalEvent) => !!e.editable && !e.allDay && e.day === e.endDay;

/**
 * Timed events for one day column, placed by the column's layout; render inside `.col`. `hour` is pixels per hour. An event being
 * dragged or resized stays in the layout as a faded copy, and is drawn on top at its new time in the column it's over.
 */
export function ExternalEvents({ day, hour, events, placed }: { day: string; hour: number; events: readonly ExternalEvent[]; placed: readonly Placed<DayEvent>[] }): ReactElement {
  const [open, setOpen] = useState<Open>(null);
  const { moving } = useUI();
  const t = useT();
  const want = useSyncExternalStore(subscribeRequest, getRequest);
  useDeleteKey();
  const moved = moving ? events.find((e) => e._id === moving.id) : undefined;
  const items = useMemo(() => placed.map((p) => p.b), [placed]);
  const rows = placed.map((p) => ({ ...p, held: p.b.b === moved }));
  if (moved && moving!.day === day) rows.push({ b: { b: moved, start: moving!.start, end: moving!.end }, depth: 0, casc: false, i: 0, n: 1, span: 1, left: moving!.left, width: moving!.width, held: false });
  const live = open ? events.find((e) => e._id === open.id) : undefined;

  useLayoutEffect(() => {
    if (!want || !items.some((x) => x.b._id === want.id)) return;
    const el = document.querySelector(`.col[data-day="${day}"] .xev[data-xid="${want.id}"]`);
    if (!el) return;
    setRequest(null);
    el.scrollIntoView({ block: 'nearest' });
    setOpen({ id: want.id, rect: el.getBoundingClientRect(), focus: want.focus });
  }, [want, items, day]);

  return (
    <>
      {rows.map(({ b: { b: e, start, end }, left, width, casc, held }) => {
        const top = (start / 60) * hour + 1, h = Math.max(16, ((end - start) / 60) * hour - 2), short = h < 34, mid = !short && h < 58;
        const drag = draggable(e) && !held, lift = moved === e && !held;
        return (
          <div
            key={lift ? `${e._id}:moving` : e._id}
            className={`xev ${short ? 'short' : ''} ${mid ? 'mid' : ''} ${casc ? 'casc' : ''} ${open?.id === e._id ? 'on' : ''} ${lift ? 'lift' : ''} ${held ? 'held' : ''}`}
            {...(held ? { 'aria-hidden': true } : { role: 'button', tabIndex: 0, 'data-xid': e._id, 'data-s': start, 'data-e': end, ...(drag ? { 'data-xev': e._id } : {}) })}
            onKeyDown={(ev) => openByKey(ev, () => setOpen({ id: e._id, rect: ev.currentTarget.getBoundingClientRect() }))}
            style={{ '--c': e.color, top, height: h, left, width, zIndex: lift ? 8 : 1 } as CSSProperties}
            onPointerDown={drag ? undefined : stop}
            onDoubleClick={stop}
            onClick={(ev) => {
              if (!justDragged()) setOpen({ id: e._id, rect: ev.currentTarget.getBoundingClientRect() });
            }}
            onContextMenu={(ev) => {
              const rect = ev.currentTarget.getBoundingClientRect();
              eventMenu(ev, e, (focus) => setOpen({ id: e._id, rect, focus }));
            }}
          >
            <span className="xev-t">{eventTitle(e.title)}</span>
            <span className="xev-m">{lift ? eventTime({ allDay: false, start: atMinute(day, start), end: atMinute(day, end) }) : eventTime(e)}</span>
            {e.meetUrl && e.end > Date.now() && !held ? (
              <button
                className="xev-join"
                onClick={(ev) => {
                  ev.stopPropagation();
                  openExternal(e.meetUrl!);
                }}
              >
                {video}
                <span>{t('calendar.event.joinShort')}</span>
              </button>
            ) : null}
            {drag ? (
              <>
                <div className="xrs top" data-xrs={e._id} data-edge="start" />
                <div className="xrs" data-xrs={e._id} data-edge="end" />
              </>
            ) : null}
          </div>
        );
      })}
      {open && live && !moved ? <EventPop e={live} anchor={open.rect} focus={open.focus} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** All-day events for one day; render inside the day's `.ad` cell. */
export function ExternalAllDay({ day, events }: { day: string; events: readonly ExternalEvent[] }): ReactElement {
  const [open, setOpen] = useState<Open>(null);
  useDeleteKey();
  useT();
  const live = open ? events.find((e) => e._id === open.id) : undefined;
  return (
    <>
      {allDayForDay(events, day).map((e) => (
        <div
          key={e._id}
          className={`xad ${open?.id === e._id ? 'on' : ''}`}
          role="button"
          tabIndex={0}
          data-xid={e._id}
          onKeyDown={(ev) => openByKey(ev, () => setOpen({ id: e._id, rect: ev.currentTarget.getBoundingClientRect() }))}
          style={{ '--c': e.color } as CSSProperties}
          onPointerDown={(ev) => {
            ev.stopPropagation();
            startAllDayDrag(ev, e);
          }}
          onDoubleClick={stop}
          onClick={(ev) => {
            if (!justDragged()) setOpen({ id: e._id, rect: ev.currentTarget.getBoundingClientRect() });
          }}
          onContextMenu={(ev) => {
            const rect = ev.currentTarget.getBoundingClientRect();
            eventMenu(ev, e, (focus) => setOpen({ id: e._id, rect, focus }));
          }}
        >
          <span>{eventTitle(e.title)}</span>
        </div>
      ))}
      {open && live ? <EventPop e={live} anchor={open.rect} focus={open.focus} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

export const pin = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
    <path d="M7 12.5s4-3.6 4-6.9a4 4 0 0 0-8 0c0 3.3 4 6.9 4 6.9Z" />
    <circle cx="7" cy="5.6" r="1.4" />
  </svg>
);
const clock = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true">
    <circle cx="7" cy="7" r="5.3" />
    <path d="M7 4.2V7l1.9 1.2" />
  </svg>
);
export const video = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
    <rect x="1.5" y="3.5" width="8" height="7" rx="1.5" />
    <path d="m9.5 6 3-1.8v5.6l-3-1.8" />
  </svg>
);

export function EventPop({ e, anchor, focus, onClose }: { e: ExternalEvent; anchor: DOMRect; focus?: boolean; onClose: () => void }): ReactElement {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const titleEl = useRef<HTMLInputElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const untitled = e.title === NO_TITLE;
  const [draft, setDraft] = useState(untitled ? '' : e.title);
  const [editingTime, setEditingTime] = useState(false);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const timeValue = (ms: number) => {
    const d = new Date(ms);
    return hm(d.getHours() * 60 + d.getMinutes());
  };
  const parseTime = (value: string, original: number): number | null => {
    const m = /^(\d{1,2})(?::(\d{1,2}))?\s*(am|pm)?$/i.exec(value.trim());
    if (!m) return null;
    const hour = Number(m[1]), minute = Number(m[2] ?? 0);
    if (hour > 23 || minute > 59 || (m[3] && (hour < 1 || hour > 12))) return null;
    const period = m[3]?.toLowerCase() ?? (new Date(original).getHours() < 12 ? 'am' : 'pm');
    return hour > 12 || hour === 0 ? hour * 60 + minute : (hour % 12 + (period === 'pm' ? 12 : 0)) * 60 + minute;
  };
  const startMinutes = parseTime(startTime, e.start), endMinutes = parseTime(endTime, e.end);
  const validTime = startMinutes !== null && endMinutes !== null && atMinute(e.endDay, endMinutes) > atMinute(e.day, startMinutes);
  const saveTime = () => {
    if (!validTime || startMinutes === null || endMinutes === null) return;
    const start = atMinute(e.day, startMinutes);
    const end = atMinute(e.endDay, endMinutes);
    if (start !== e.start || end !== e.end) updateEvent(e, { start, end });
    setEditingTime(false);
  };
  const sent = useRef(draft);
  const commit = () => {
    if (!e.editable || draft.trim() === sent.current.trim()) return;
    sent.current = draft;
    renameEvent(e, draft);
  };
  const live = useRef({ commit, e, onClose });
  live.current = { commit, e, onClose };

  useLayoutEffect(() => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const right = anchor.right + 8 + r.width <= window.innerWidth - 8;
    const left = right ? anchor.right + 8 : anchor.left - 8 - r.width;
    setPos({ left: Math.max(8, left), top: Math.max(8, Math.min(anchor.top, window.innerHeight - r.height - 8)) });
  }, [anchor, editingTime]);
  const placed = !!pos;
  useEffect(() => {
    if (focus && placed) titleEl.current?.select();
  }, [focus, placed]);
  useEffect(() => {
    const away = (ev: PointerEvent) => {
      if (box.current?.contains(ev.target as Node)) return;
      live.current.commit();
      live.current.onClose();
    };
    const key = (ev: KeyboardEvent) => {
      const inTitle = ev.target === titleEl.current;
      const inTime = (ev.target as Element | null)?.closest?.('.xev-time-edit');
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        if (inTime) {
          setEditingTime(false);
          return;
        }
        live.current.onClose();
      } else if ((ev.key === 'Backspace' || ev.key === 'Delete') && !inTitle && !inTime && live.current.e.editable && !ev.metaKey && !ev.altKey && !ev.ctrlKey) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        live.current.onClose();
        deleteEvent(live.current.e);
      }
    };
    const blur = () => {
      live.current.commit();
      live.current.onClose();
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('blur', blur);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', blur);
    };
  }, []);
  return createPortal(
    <div
      ref={box}
      className="pop xev-pop"
      role="dialog"
      aria-label={eventTitle(e.title)}
      style={{ '--c': e.color, left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' } as CSSProperties}
      onPointerDown={stop}
      onDoubleClick={stop}
      onContextMenu={(ev) => ev.preventDefault()}
    >
      <div className="xev-ph">
        <i className="xev-sq" />
        {e.editable ? (
          <input
            ref={titleEl}
            className="xev-title"
            value={draft}
            placeholder={t('calendar.event.addTitle')}
            spellCheck={false}
            aria-label={t('calendar.event.title')}
            onChange={(ev) => setDraft(ev.target.value)}
            onBlur={commit}
            onKeyDown={(ev) => {
              if (ev.key !== 'Enter') return;
              ev.preventDefault();
              commit();
              ev.currentTarget.blur();
            }}
          />
        ) : (
          <h3>{eventTitle(e.title)}</h3>
        )}
      </div>
      <div className="xev-rows">
        <div className="xev-r">
          {clock}
          <span className="xev-when">
            {eventDate(e)}
            {e.allDay ? null : editingTime ? (
              <span className="xev-time-edit">
                <input autoFocus type="text" aria-label={t('calendar.startTime')} value={startTime} onFocus={(ev) => ev.currentTarget.select()} onChange={(ev) => setStartTime(ev.target.value)} onKeyDown={(ev) => { if (ev.key === 'Enter') saveTime(); }} />
                <span>–</span>
                <input type="text" aria-label={t('calendar.endTime')} value={endTime} onFocus={(ev) => ev.currentTarget.select()} onChange={(ev) => setEndTime(ev.target.value)} onKeyDown={(ev) => { if (ev.key === 'Enter') saveTime(); }} />
                <button type="button" onClick={saveTime} disabled={!validTime}>{t('settings.save')}</button>
              </span>
            ) : e.editable ? (
              <button type="button" className="xev-time" aria-label={t('calendar.event.editTime')} onClick={() => {
                setStartTime(timeValue(e.start));
                setEndTime(timeValue(e.end));
                setEditingTime(true);
              }}>{eventTime(e)}</button>
            ) : <span className="xev-time-static">{eventTime(e)}</span>}
          </span>
        </div>
        <div className="xev-r">
          <ProviderGlyph provider="google" size={14} />
          <span>
            {e.calendarName}
            {e.calendarName !== e.account ? <span className="xev-dim"> · {e.account}</span> : null}
          </span>
        </div>
        {e.location ? (
          <div className="xev-r">
            {pin}
            <span className="xev-loc">{e.location}</span>
          </div>
        ) : null}
      </div>
      {e.meetUrl || e.url || e.editable ? (
        <div className="xev-f">
          {e.meetUrl ? (
            <button className="btn pri" onClick={() => openExternal(e.meetUrl!)}>
              {video}
              {t('calendar.event.join')}
            </button>
          ) : null}
          {e.url ? (
            <button className="btn ghost" onClick={() => openExternal(e.url!)}>
              {e.meetUrl && e.editable ? t('calendar.event.openGoogleShort') : t('calendar.event.openGoogle')}
            </button>
          ) : null}
          {e.editable ? (
            <button
              className="linkbtn del xev-del"
              onClick={() => {
                onClose();
                deleteEvent(e);
              }}
            >
              {t('settings.delete')}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
