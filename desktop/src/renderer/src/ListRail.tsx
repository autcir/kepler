// The agents list's right edge: drag to resize it, double-click for the default width. It moves like the sidebar's edge
// (SideRail.tsx), with the same cursor while it drags, and its width is kept across launches; unlike the sidebar it
// never collapses, and stays between LIST_MIN (a face, a name, the time and a useful line of preview) and LIST_MAX. Its
// width is set on the window (--list-user), so In flight can make room for it (InFlight.css).
import { useRef, type PointerEvent, type ReactElement, type RefObject } from 'react';
import { setUI } from './store';
import { useT } from '../../shared/i18n/react';

/** The narrowest a view's list (Agents, Inbox) ever gets, however narrow the window: the chat beside it gives way first. */
export const LIST_MIN = 320;
export const LIST_MAX = 420;
export const LIST_DEFAULT = 380;

/** The width the list draws at: the one you dragged to, within the limits, or the default (null). */
export const listWidth = (w: number | null): number => (w === null || !Number.isFinite(w) ? LIST_DEFAULT : Math.min(LIST_MAX, Math.max(LIST_MIN, Math.round(w))));

/** The cursor shows the ways the edge can still move: only out at the narrowest, only in at the widest. */
export const listCursor = (w: number): string => (w <= LIST_MIN ? 'e-resize' : w >= LIST_MAX ? 'w-resize' : 'col-resize');

/** Keeps a width for good (null puts the default back). */
export const keepListWidth = (w: number | null): void => setUI({ agentListW: w === null ? null : listWidth(w) });

type Drag = { id: number; x0: number; grab: number; w: number; moved: boolean; host: HTMLElement };

const html = (): HTMLElement => document.documentElement;

export function ListRail({ list }: { list: RefObject<HTMLElement | null> }): ReactElement {
  const t = useT();
  const drag = useRef<Drag | null>(null);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const host = list.current?.closest<HTMLElement>('.win');
    if (e.button !== 0 || !list.current || !host) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const w = list.current.getBoundingClientRect().width;
    drag.current = { id: e.pointerId, x0: e.clientX, grab: e.clientX - w, w, moved: false, host };
    html().classList.add('side-resizing');
    html().style.setProperty('--rail-cursor', listCursor(w));
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || (!d.moved && Math.abs(e.clientX - d.x0) < 3)) return;
    d.moved = true;
    d.w = listWidth(e.clientX - d.grab);
    d.host.style.setProperty('--list-user', `${d.w}px`);
    html().style.setProperty('--rail-cursor', listCursor(d.w));
  };

  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    html().classList.remove('side-resizing');
    if (d.moved) keepListWidth(d.w);
  };

  return (
    <div className="ag-rail">
      <div className="ag-rail-grip" role="separator" aria-orientation="vertical" aria-label={t('agents.list.grip')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onDoubleClick={() => keepListWidth(null)} />
    </div>
  );
}
