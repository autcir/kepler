// In the session popover, the row that says where the session goes: a yoji session (and, while Settings shows task
// sessions on a Google calendar, a toggle to also show this one there) or, for an empty session, an event on one of
// your editable Google calendars.
import { Fragment, useState, type CSSProperties, type ReactElement } from 'react';
import { calendarControls, googleToggle, sessionSummary, writableCalendars } from '../../../shared/calendar';
import { closeBlockPop } from '../actions';
import { act, getModel, run, useModel } from '../data';
import { atMinute, createEvent } from '../editEvents';
import { openEvent } from '../ExternalEvents';
import { I } from '../icons';
import { useIntegrations, type Calendar, type Connection } from '../integrationsData';
import { setUI } from '../store';
import { useT } from '../../../shared/i18n/react';
import './CalendarChoice.css';

/** Enabled calendars yoji can write to, with their account. */
export function useWritableCalendars(): { cal: Calendar; conn: Connection }[] {
  const { calendars, connections } = useIntegrations();
  return writableCalendars(calendars, connections);
}

export function CalendarChoice({ sessionId, title }: { sessionId: string; title: string }): ReactElement | null {
  const m = useModel();
  const t = useT();
  const { calendars, connections } = useIntegrations();
  const [open, setOpen] = useState(false);
  const [asEvent, setAsEvent] = useState(false);
  const b = m.session(sessionId);
  if (!b) return null;
  const { google, accounts } = calendarControls(calendars, connections, b, !m.tasksIn(b).length);
  if (!google && !accounts.length) return null;
  const event = asEvent && accounts.length > 0;
  const [kind, ...rest] = (event ? t('calendar.choice.eventPick') : sessionSummary(google)).split(' · ');

  const toGoogle = async (cal: Calendar, conn: Connection) => {
    const s = getModel().session(sessionId);
    if (!s) return;
    const start = atMinute(s.day, s.start), end = atMinute(s.day, s.end);
    void run({ kind: 'deleteSession', id: sessionId }).catch(() => undefined);
    closeBlockPop();
    setUI({ sel: null });
    const id = await createEvent({ calendar: cal._id, title, start, end }, { color: cal.color, calendarName: cal.name, account: conn.label });
    if (id) openEvent(id, !title.trim());
  };

  return (
    <div className="cc">
      <button
        className={`cc-btn ${open ? 'on' : ''}`}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setAsEvent(false);
        }}
      >
        {I.cal}
        <i className={`cc-dot ${event ? 'hollow' : ''}`} style={{ '--c': m.sessionColor(b) } as CSSProperties} />
        <span>{kind}</span>
        <span className="cc-sub">· {rest.join(' · ')}</span>
        {I.chev}
      </button>
      {open ? (
        <div className="cc-panel">
          {accounts.length ? (
            <div className="seg cc-seg" role="radiogroup" aria-label={t('calendar.choice.type')}>
              <button role="radio" aria-checked={!event} className={event ? '' : 'on'} onClick={() => setAsEvent(false)}>
                {t('calendar.choice.session')}
              </button>
              <button role="radio" aria-checked={event} className={event ? 'on' : ''} onClick={() => setAsEvent(true)}>
                {t('calendar.choice.event')}
              </button>
            </div>
          ) : null}
          {event ? (
            <div className="cc-list" role="listbox" aria-label={t('calendar.choice.calendar')}>
              {accounts.map(({ conn, cals }) => (
                <Fragment key={conn._id}>
                  {accounts.length > 1 ? <div className="cc-acct">{conn.label}</div> : null}
                  {cals.map((cal) => (
                    <button key={cal._id} role="option" aria-selected={false} className="cc-opt" onClick={() => void toGoogle(cal, conn)}>
                      <i className="cc-dot" style={{ '--c': cal.color } as CSSProperties} />
                      <span>{cal.name}</span>
                    </button>
                  ))}
                </Fragment>
              ))}
            </div>
          ) : google ? (
            <button role="switch" aria-checked={google.on} className="cc-tog" onClick={() => void act(googleToggle(sessionId, !google.on))}>
              <span className="cc-tog-t">
                {t('calendar.choice.alsoShow')}
                <span className="cc-sub">{google.place}</span>
              </span>
              <i className={`cc-sw ${google.on ? 'on' : ''}`} />
            </button>
          ) : (
            <div className="cc-note">{t('calendar.choice.onlyYojiNote')}</div>
          )}
        </div>
      ) : null}
    </div>
  );
}
