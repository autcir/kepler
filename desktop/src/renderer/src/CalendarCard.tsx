// The calendar's hover card: rest the pointer on a block, or move keyboard focus to it, and a small card
// shows what the block cuts short. One controller per calendar watches its blocks (sessions and Google events, in the
// week, day and month views); eventCard.ts decides the fields and where the card sits.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { idOf } from '../../shared/types';
import { useModel } from './data';
import { CARD_DELAY, CARD_GRACE, CARD_WARM, eventCard, placeCard, sessionCard, type CardFields, type CardGuest } from './eventCard';
import { pin, video } from './ExternalEvents';
import { I } from './icons';
import { findEvent, openExternal, useEventDetails, type ExternalEvent } from './integrationsData';
import { ProviderGlyph } from './layers/SettingsIntegrations';
import { getUI, toast, useUI } from './store';
import { useT } from '../../shared/i18n/react';
import type { Key } from '../../shared/i18n';
import './CalendarCard.css';

type Target = { kind: 'event' | 'session'; id: string; el: HTMLElement };

const BLOCK = '[data-xid], [data-block]';
const CARD_ID = 'cal-card';

/** Something else owns the calendar right now: a drag or resize, a popover, menu or modal, or a Google event's popover. */
function blocked(): boolean {
  const ui = getUI();
  return ui.layers.length > 0 || !!ui.moving || !!ui.lift || !!ui.ghost || !!ui.pill || !!document.querySelector('.xev-pop');
}

/** The hover card for the calendar under `root`. Mount once per calendar. */
export function CalendarCard({ root, external }: { root: RefObject<HTMLElement | null>; external: readonly ExternalEvent[] }): ReactElement | null {
  const [shown, setShown] = useState<Target | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  useT();
  const cur = useRef<Target | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const showTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const warmUntil = useRef(0);
  const ui = useUI(), m = useModel();

  const close = useRef(() => {});
  const fade = useRef(() => {});
  fade.current = () => {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      close.current();
      warmUntil.current = Date.now() + CARD_WARM;
    }, CARD_GRACE);
  };
  close.current = () => {
    warmUntil.current = 0;
    clearTimeout(showTimer.current);
    clearTimeout(hideTimer.current);
    cur.current = null;
    setShown(null);
    setPending(null);
  };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const targetOf = (n: EventTarget | null): Target | null => {
      const t = (n as Element | null)?.closest?.<HTMLElement>(BLOCK);
      if (!t || !el.contains(t)) return null;
      return t.dataset.xid ? { kind: 'event', id: t.dataset.xid, el: t } : { kind: 'session', id: t.dataset.block!, el: t };
    };
    const inCard = (n: EventTarget | null) => !!n && !!card.current?.contains(n as Node);
    const open = (t: Target) => {
      clearTimeout(showTimer.current);
      clearTimeout(hideTimer.current);
      cur.current = t;
      setShown(t);
    };
    // A card that is up, or just faded, moves to the next block at once; otherwise it waits for the pointer or focus to rest.
    const intend = (t: Target) => {
      clearTimeout(hideTimer.current);
      if (cur.current?.el === t.el) return;
      if (cur.current || Date.now() < warmUntil.current) return open(t);
      clearTimeout(showTimer.current);
      setPending(t.kind === 'event' ? t.id : null);
      showTimer.current = setTimeout(() => {
        if (t.el.isConnected && !blocked()) open(t);
      }, CARD_DELAY);
    };
    const leave = () => {
      clearTimeout(showTimer.current);
      if (!cur.current) return setPending(null);
      fade.current();
    };
    const over = (e: PointerEvent) => {
      const t = targetOf(e.target);
      if (!t || e.buttons || blocked()) return;
      intend(t);
    };
    const out = (e: PointerEvent) => {
      const from = targetOf(e.target), to = e.relatedTarget as Node | null;
      if (!from || (to && from.el.contains(to)) || inCard(to) || targetOf(to)) return;
      leave();
    };
    const focusIn = (e: FocusEvent) => {
      const t = targetOf(e.target);
      if (t && document.documentElement.dataset.input === 'key' && !blocked()) intend(t);
    };
    const focusOut = (e: FocusEvent) => {
      if (!targetOf(e.target) || targetOf(e.relatedTarget) || inCard(e.relatedTarget)) return;
      leave();
    };
    const down = (e: PointerEvent) => {
      if (!inCard(e.target)) close.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const up = !!cur.current;
      close.current();
      if (!up) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const scroll = (e: Event) => {
      if (!inCard(e.target)) close.current();
    };
    const blur = () => close.current();
    el.addEventListener('pointerover', over);
    el.addEventListener('pointerout', out);
    el.addEventListener('focusin', focusIn);
    el.addEventListener('focusout', focusOut);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key, true);
    document.addEventListener('scroll', scroll, true);
    window.addEventListener('blur', blur);
    return () => {
      el.removeEventListener('pointerover', over);
      el.removeEventListener('pointerout', out);
      el.removeEventListener('focusin', focusIn);
      el.removeEventListener('focusout', focusOut);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('scroll', scroll, true);
      window.removeEventListener('blur', blur);
      clearTimeout(showTimer.current);
      clearTimeout(hideTimer.current);
    };
  }, [root]);

  const busy = ui.layers.length > 0 || !!ui.moving || !!ui.lift || !!ui.ghost || !!ui.pill;
  useEffect(() => {
    if (busy) close.current();
  }, [busy]);

  const details = useEventDetails(shown?.kind === 'event' ? shown.id : pending);
  const event = shown?.kind === 'event' ? external.find((e) => e._id === shown.id) ?? findEvent(shown.id) : undefined;
  const session = shown?.kind === 'session' ? m.session(shown.id) : undefined;
  const fields: CardFields | null = event
    ? eventCard(event, details, Intl.DateTimeFormat().resolvedOptions().timeZone)
    : session
    ? sessionCard({
        name: m.sessionName(session),
        color: m.sessionColor(session),
        day: session.day,
        start: session.start,
        end: session.end,
        onGoogle: !!session.mirror,
        tasks: m.tasksIn(session).map((t) => ({ id: t._id, code: idOf(t), title: t.title, done: t.status === 'done', over: m.overdue(t) })),
      })
    : null;
  const measure = fields && JSON.stringify(fields);

  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!shown || !card.current) return setPos(null);
    const r = shown.el.getBoundingClientRect();
    setPos(placeCard(r, { width: card.current.offsetWidth, height: card.current.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
  }, [shown, measure]);

  useEffect(() => {
    if (!shown || !fields) return;
    shown.el.setAttribute('aria-describedby', CARD_ID);
    return () => shown.el.removeAttribute('aria-describedby');
  }, [shown, !!fields]);

  if (!shown || !fields) return null;
  return createPortal(
    <div
      ref={card}
      id={CARD_ID}
      className="cal-card"
      role="tooltip"
      style={{ '--c': fields.color, left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? undefined : 'hidden' } as CSSProperties}
      onPointerLeave={(e) => {
        const to = e.relatedTarget as Node | null;
        if (to && cur.current?.el.contains(to)) return;
        fade.current();
      }}
      onPointerEnter={() => clearTimeout(hideTimer.current)}
    >
      <Card f={fields} kind={shown.kind} />
    </div>,
    document.body,
  );
}

const RSVP_LABEL: Record<CardGuest['rsvp'], Key> = { yes: 'calendar.card.going', maybe: 'calendar.card.maybe', no: 'calendar.card.declined', waiting: 'calendar.card.awaiting' };

function Rsvp({ r }: { r: CardGuest['rsvp'] }): ReactElement {
  const t = useT();
  return (
    <i className={`cal-card-rsvp ${r}`} aria-label={t(RSVP_LABEL[r])}>
      {r === 'yes' ? (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m2.2 5.3 1.9 1.9 3.8-4.2" /></svg>
      ) : r === 'no' ? (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="m2.8 2.8 4.4 4.4M7.2 2.8 2.8 7.2" /></svg>
      ) : r === 'maybe' ? '?' : null}
    </i>
  );
}

const URL_IN_TEXT = /(https?:\/\/[^\s<>"')\]]+)/g;

/** Notes as plain text, with web addresses opening in the browser. */
function Notes({ text }: { text: string }): ReactElement {
  return (
    <div className="cal-card-body">
      {text.split(URL_IN_TEXT).map((part, i) =>
        i % 2 ? (
          <a key={i} href={part} onClick={(e) => { e.preventDefault(); openExternal(part); }}>{part}</a>
        ) : (
          part
        ),
      )}
    </div>
  );
}

/** Two heads, for the guests row (the user icon's stroke and size). */
const people = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
    <circle cx="5.2" cy="4.9" r="2.1" />
    <path d="M1.4 11.8c.4-2 1.9-3.2 3.8-3.2s3.4 1.2 3.8 3.2" />
    <path d="M9.3 2.9a2.1 2.1 0 0 1 0 4M10.6 8.8c1 .5 1.7 1.6 2 3" />
  </svg>
);
/** Lines of text, for the notes row. */
const notesIcon = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
    <path d="M2.5 3.5h9M2.5 7h9M2.5 10.5h5.5" />
  </svg>
);

/** One row of the card: an icon in the icon column, then its text. */
function Row({ icon, className, children }: { icon: ReactElement; className?: string; children: ReactNode }): ReactElement {
  return (
    <div className={className ? `cal-card-r ${className}` : 'cal-card-r'}>
      <span className="cal-card-i">{icon}</span>
      <div className="cal-card-x">{children}</div>
    </div>
  );
}

function Card({ f, kind }: { f: CardFields; kind: Target['kind'] }): ReactElement {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = (url: string) => void navigator.clipboard.writeText(url).then(() => setCopied(true), () => toast(t('calendar.card.copyFailed'), false, 'error'));
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1400);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <>
      <div className="cal-card-t">{f.title}</div>
      <div className="cal-card-rows">
        <Row icon={I.cal}>{f.date}</Row>
        <Row icon={I.clock}>
          <span>
            {f.time}
            {f.length ? <span className="cal-card-dim"> · {f.length}</span> : null}
          </span>
          {f.zone ? <span className="cal-card-sub">{f.zone}</span> : null}
          {f.declined ? <span className="cal-card-sub">{t('calendar.card.youDeclined')}</span> : null}
        </Row>
        {f.location ? <Row icon={pin}>{f.location}</Row> : null}
        {f.link ? (
          <Row icon={video} className="cal-card-link">
            <a href={f.link.url} title={f.link.url} onClick={(e) => { e.preventDefault(); openExternal(f.link!.url); }}>{f.link.label}</a>
            <button type="button" className="cal-card-copy" aria-label={t('calendar.card.copyLink')} onClick={() => copy(f.link!.url)}>
              {copied ? t('settings.copied') : I.copy}
            </button>
          </Row>
        ) : null}
        {f.guests ? (
          <Row icon={people} className="cal-card-guests">
            <span>{t('calendar.card.guests', { count: f.guests.total })}</span>
            {f.guests.tally ? <span className="cal-card-sub">{f.guests.tally}</span> : null}
            <ul className="cal-card-people">
              {f.guests.list.map((g) => (
                <li key={g.key} className={g.rsvp === 'no' ? 'no' : undefined}>
                  <Rsvp r={g.rsvp} />
                  <span className="cal-card-name">{g.name}</span>
                  {g.organizer ? <span className="cal-card-dim">{t('calendar.card.organizer')}</span> : g.optional ? <span className="cal-card-dim">{t('calendar.card.optional')}</span> : null}
                </li>
              ))}
              {f.guests.more > 0 ? <li className="cal-card-more">{t('calendar.card.more', { count: f.guests.more })}</li> : null}
            </ul>
          </Row>
        ) : null}
        {f.organizer ? (
          <Row icon={I.user}>
            {f.organizer}
            <span className="cal-card-dim"> · {t('calendar.card.organizer')}</span>
          </Row>
        ) : null}
        {f.tasks ? (
          <Row icon={I.list} className="cal-card-tasks">
            <ul>
              {f.tasks.list.map((t) => (
                <li key={t.id} className={`${t.done ? 'done' : ''} ${t.over ? 'over' : ''}`}>
                  <span className="cal-card-code">{t.code}</span>
                  <span className="cal-card-name">{t.title}</span>
                </li>
              ))}
              {f.tasks.more > 0 ? <li className="cal-card-more">{t('calendar.card.more', { count: f.tasks.more })}</li> : null}
            </ul>
          </Row>
        ) : null}
        {f.notes ? (
          <Row icon={notesIcon} className="cal-card-notes">
            <Notes text={f.notes} />
          </Row>
        ) : null}
        <Row icon={kind === 'event' ? <ProviderGlyph provider="google" size={14} /> : <i className="cal-card-sq" />} className="cal-card-src">
          <span className="cal-card-ell">
            {f.source}
            {f.sourceDetail ? <span className="cal-card-dim"> · {f.sourceDetail}</span> : null}
          </span>
        </Row>
      </div>
    </>
  );
}
