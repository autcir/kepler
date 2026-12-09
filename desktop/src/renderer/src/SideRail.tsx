// The sidebar's right edge: drag to resize, click to collapse (⌘\ too). The width eases after the pointer on the slide's
// curve and lands softly at the widest. Dragged narrow, the contents fade with the edge, and once the edge passes the
// snap point the sidebar slides away; dragged from the window's left edge while hidden, it comes back out under the
// pointer. The cursor says which way it can still go. Proportions and timing were measured frame by frame
// from Pontus Abrahamsson's "it's in the details" clip.
import { useRef, type PointerEvent, type ReactElement } from 'react';
import { SLIDE_MS } from '../../shared/motion';
import { getUI, setUI, toggleSidebar } from './store';
import { useT } from '../../shared/i18n/react';

/** The slide's length, shared by ⌘\, the toggle button and a snap (the shared slide; its curve is --ease-standard in styles.css). */
export const SIDE_MS = SLIDE_MS;

export type SideLimits = { max: number; fadeStart: number; fadeEnd: number; snap: number };

/** Every limit is a share of the sidebar's default width, so the 200px sidebar of a small window keeps the same feel. */
export const sideLimits = (base: number): SideLimits => ({ max: Math.round(base * 1.39), fadeStart: Math.round(base * 0.686), fadeEnd: Math.round(base * 0.472), snap: Math.round(base * 0.445) });

/** How much of the sidebar's contents shows at a width: all of it down to fadeStart, none at fadeEnd. */
export const sideFade = (w: number, l: SideLimits): number => Math.min(1, Math.max(0, (w - l.fadeEnd) / (l.fadeStart - l.fadeEnd)));

/** Where a drag leaves the sidebar when it's let go: hidden (null) below the snap point, else at a width that draws it whole. */
export const settleWidth = (w: number, l: SideLimits): number | null => (w < l.snap ? null : Math.min(l.max, Math.max(l.fadeStart, Math.round(w))));

/** The cursor shows the ways the edge can still move: only out while hidden, only in at the widest. */
export const railCursor = (w: number | null, l: SideLimits): string => (w === null ? 'e-resize' : w >= l.max ? 'w-resize' : 'col-resize');

type Drag = { id: number; x0: number; grab: number; fromHidden: boolean; moved: boolean; done: boolean; w: number; until: number; l: SideLimits; win: HTMLElement; side: HTMLElement };

const html = (): HTMLElement => document.documentElement;

/** Puts the sidebar back at the width it keeps (the last one dragged to, or the window's default). */
const restoreWidth = (win: HTMLElement): void => {
  const w = getUI().sideW;
  if (w === null) win.style.removeProperty('--side-user');
  else win.style.setProperty('--side-user', `${w}px`);
};

export function SideRail({ hidden }: { hidden: boolean }): ReactElement {
  const drag = useRef<Drag | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const t = useT();

  const measure = () => {
    const win = rail.current?.closest<HTMLElement>('.win'), side = win?.querySelector<HTMLElement>('.side');
    if (!win || !side) return null;
    return { win, side, l: sideLimits(parseFloat(getComputedStyle(win).getPropertyValue('--side-w')) || 236), w: side.getBoundingClientRect().width };
  };

  const enter = () => {
    const m = measure();
    if (m && rail.current && !drag.current) rail.current.style.cursor = railCursor(hidden ? null : m.w, m.l);
  };

  const snap = (d: Drag) => {
    d.done = true;
    d.until = performance.now() + SIDE_MS + 50;
    html().style.setProperty('--rail-cursor', railCursor(null, d.l));
    restoreWidth(d.win);
    setUI({ sideHidden: true });
  };

  // While the edge moves under a drag, and until it has settled after one, the contents' opacity follows where the
  // edge is drawn (not where the pointer is), and a drag that started open snaps once the drawn edge passes the snap point.
  const follow = (d: Drag) => {
    const tick = () => {
      const x = d.side.getBoundingClientRect().right;
      d.win.style.setProperty('--side-fade', String(sideFade(x, d.l)));
      if (drag.current === d && d.moved && !d.fromHidden && !d.done && x < d.l.snap) snap(d);
      if (drag.current === d || performance.now() < d.until) requestAnimationFrame(tick);
      else if (!drag.current) d.win.style.removeProperty('--side-fade');
    };
    requestAnimationFrame(tick);
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const m = measure();
    if (!m) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const d: Drag = { id: e.pointerId, x0: e.clientX, grab: hidden ? 0 : e.clientX - m.w, fromHidden: hidden, moved: false, done: false, w: hidden ? 0 : m.w, until: 0, l: m.l, win: m.win, side: m.side };
    drag.current = d;
    html().classList.add('side-resizing');
    html().style.setProperty('--rail-cursor', railCursor(hidden ? null : m.w, m.l));
    follow(d);
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || d.done || (!d.moved && Math.abs(e.clientX - d.x0) < 3)) return;
    if (!d.moved && d.fromHidden) setUI({ sideHidden: false });
    d.moved = true;
    d.w = Math.min(d.l.max, Math.max(0, Math.round(e.clientX - d.grab)));
    d.win.style.setProperty('--side-user', `${d.w}px`);
    html().style.setProperty('--rail-cursor', railCursor(d.w, d.l));
  };

  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    html().classList.remove('side-resizing');
    if (!d.moved) return toggleSidebar();
    if (d.done) return;
    d.until = performance.now() + SIDE_MS + 50;
    const w = settleWidth(d.w, d.l);
    if (w === null) {
      restoreWidth(d.win);
      return setUI({ sideHidden: true });
    }
    d.win.style.setProperty('--side-user', `${w}px`);
    setUI({ sideHidden: false, sideW: w });
  };

  return <div ref={rail} className="side-rail" role="separator" aria-orientation="vertical" aria-label={t('shell.sideRail')} onPointerEnter={enter} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} />;
}
