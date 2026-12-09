// Settings › General › Time zone: a pill and its popover in the model picker's look (ModelPicker.css). Automatic follows
// this Mac; any other row pins that zone for every device (src/shared/timeZone.ts).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { deviceZone, zoneLabel, zoneOptions, zoneCity, zoneOffset } from '../../shared/timeZone';
import { I } from './icons';
import { t } from '../../shared/i18n';
import { useT } from '../../shared/i18n/react';
import './ModelPicker.css';

const WIDTH = 380;

/** The pill's text: the pinned zone, or Automatic and this Mac's zone. */
export const zonePillLabel = (pinned: string, here = deviceZone()): string => (pinned ? zoneLabel(pinned) : t('settings.timeZone.autoAt', { zone: zoneLabel(here) }));

export function TimeZonePicker({ value, onChange }: { value: string; onChange: (tz: string) => void }): ReactElement {
  const [open, setOpen] = useState(false);
  const pill = useRef<HTMLButtonElement>(null);
  const t = useT();
  const label = zonePillLabel(value);
  return (
    <>
      <button ref={pill} type="button" className={'mpk-pill ' + (open ? 'on' : '')} aria-haspopup="dialog" aria-expanded={open} aria-label={t('settings.timeZone') + ': ' + label} onClick={() => setOpen((o) => !o)}>
        <span className="mpk-pill-lab">{label}</span>
        {I.chev}
      </button>
      {open ? (
        <Popover
          anchor={pill.current}
          value={value}
          onChange={onChange}
          close={(refocus) => {
            setOpen(false);
            if (refocus) pill.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}

type Row = { id: string; name: string; offset: string };

function Popover({ anchor, value, onChange, close }: { anchor: HTMLElement | null; value: string; onChange: (tz: string) => void; close: (refocus: boolean) => void }): ReactElement {
  const root = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), scroller = useRef<HTMLDivElement>(null), pointer = useRef<{ x: number; y: number } | null>(null);
  const [q, setQ] = useState('');
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; maxHeight?: number }>({ left: -9999, top: 0 });
  const here = useMemo(deviceZone, []);
  const rows: Row[] = useMemo(() => {
    const zones = zoneOptions(q).map((z) => ({ id: z.id, name: z.city, offset: z.region ? z.offset + ' · ' + z.region : z.offset }));
    return q.trim() ? zones : [{ id: '', name: t('settings.timeZone.autoAt', { zone: zoneCity(here) }), offset: zoneOffset(here) }, ...zones];
  }, [q, here]);
  const [at, setAt] = useState(() => Math.max(0, rows.findIndex((r) => r.id === value)));

  useLayoutEffect(() => {
    const r = anchor?.getBoundingClientRect();
    if (!r) return;
    const left = Math.max(8, Math.min(r.right - WIDTH, window.innerWidth - WIDTH - 8));
    setPos(r.top > window.innerHeight / 2 ? { left, bottom: window.innerHeight - r.top + 6, maxHeight: Math.min(440, r.top - 14) } : { left, top: r.bottom + 6, maxHeight: Math.min(440, window.innerHeight - r.bottom - 14) });
  }, [anchor]);
  useEffect(() => {
    input.current?.focus();
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !anchor?.contains(t)) close(false);
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [anchor]);
  useLayoutEffect(() => {
    scroller.current?.querySelector('.mpk-opt.at')?.scrollIntoView({ block: 'nearest' });
  }, [at, q]);

  const pick = (row: Row | undefined) => {
    if (!row) return;
    if (row.id !== value) onChange(row.id);
    close(true);
  };
  /** Only a real move of the pointer highlights a row; Chromium also sends one when the list scrolls under a still pointer. */
  const moved = (e: ReactMouseEvent) => {
    const was = pointer.current;
    pointer.current = { x: e.clientX, y: e.clientY };
    return !!was && (was.x !== e.clientX || was.y !== e.clientY);
  };

  return createPortal(
    <div
      ref={root}
      className="pop mpk tzp"
      role="dialog"
      aria-label={t('settings.timeZone')}
      style={{ width: WIDTH, ...pos }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') return e.preventDefault(), close(true);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          return setAt(Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))));
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          pick(rows[at]);
        }
      }}
    >
      <label className="mpk-search">
        {I.search}
        <input
          ref={input}
          value={q}
          placeholder={t('settings.timeZone.search')}
          aria-label={t('settings.timeZone.searchLabel')}
          spellCheck={false}
          onChange={(e) => {
            setQ(e.target.value);
            setAt(0);
          }}
        />
      </label>
      <div ref={scroller} className="mpk-list" role="listbox" aria-label={t('settings.timeZone.list')}>
        {rows.map((row, i) => (
          <div key={row.id || 'auto'} role="option" aria-selected={row.id === value} className={'mpk-opt ' + (i === at ? 'at ' : '') + (row.id ? '' : 'tzp-auto')} onMouseMove={(e) => moved(e) && i !== at && setAt(i)} onClick={() => pick(row)}>
            <span className="mpk-name">{row.name}</span>
            <span className="tzp-off">{row.offset}</span>
            <span className="mpk-tick">{row.id === value ? I.check : null}</span>
          </div>
        ))}
        {rows.length ? null : <div className="mpk-empty">{t('settings.timeZone.none')}</div>}
      </div>
    </div>,
    document.body,
  );
}
