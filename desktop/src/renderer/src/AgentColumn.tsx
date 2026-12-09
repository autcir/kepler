// yoji Agent docked as a column on the window's right, as a side panel: it pushes the view over instead of
// floating on it, so it never covers a composer. Its left edge drags to resize it, like the agents list's edge
// (ListRail.tsx); a double-click widens it as far as dragging would, and the next one puts the default back. The width is
// kept across launches. It opens and closes by growing from and back into the window's right edge on the slide curve,
// its contents held at their final width meanwhile, so nothing in the panel rewraps or scrolls while it moves.
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactElement, type ReactNode } from 'react';
import { reduced } from './motion';
import { getUI, setUI } from './store';
import { useT } from '../../shared/i18n/react';

/** The panel's narrowest (its composer with the context chip and Send on one row), default and widest widths. */
export const AGENT_MIN = 320;
export const AGENT_MAX = 640;
export const AGENT_DEFAULT = 400;

/** The width the panel draws at: the one you dragged to, within the limits, or the default (null). */
export const agentWidth = (w: number | null): number => (w === null || !Number.isFinite(w) ? AGENT_DEFAULT : Math.min(AGENT_MAX, Math.max(AGENT_MIN, Math.round(w))));

/** The cursor shows the ways the edge can still move: only out (left) at the narrowest, only in at the widest. */
export const agentCursor = (w: number): string => (w <= AGENT_MIN ? 'w-resize' : w >= AGENT_MAX ? 'e-resize' : 'col-resize');

/** A double-click on the edge: as wide as dragging would go, or the default back once it's there. */
export const agentWidened = (w: number | null): number | null => (agentWidth(w) >= AGENT_MAX ? null : AGENT_MAX);

/** Keeps a width for good (null puts the default back). */
export const keepAgentWidth = (w: number | null): void => setUI({ agentW: w === null ? null : agentWidth(w) });

/**
 * enter and leave lay the column out at its open width for one measure before paint (--ya-w, the width its contents
 * hold while it moves); in and out are the motion; open is at rest, the only phase with the resize edge.
 */
type Phase = 'enter' | 'in' | 'open' | 'leave' | 'out';
type Drag = { id: number; x0: number; right: number; w: number; moved: boolean; host: HTMLElement };

const html = (): HTMLElement => document.documentElement;

/** The column while `open`, and while it closes after; `children` is the panel. */
export function AgentColumn({ open, children }: { open: boolean; children: ReactNode }): ReactElement | null {
  const t = useT();
  const [phase, setPhase] = useState<Phase | null>(open ? 'enter' : null);
  const col = useRef<HTMLDivElement>(null), drag = useRef<Drag | null>(null);
  if (open && (phase === null || phase === 'leave' || phase === 'out')) setPhase('enter');
  if (!open && (phase === 'enter' || phase === 'in' || phase === 'open')) setPhase('leave');
  useLayoutEffect(() => {
    const el = col.current;
    if (!el || (phase !== 'enter' && phase !== 'leave')) return;
    el.style.setProperty('--ya-w', `${el.getBoundingClientRect().width}px`);
    if (reduced()) setPhase(phase === 'enter' ? 'open' : null);
    else setPhase(phase === 'enter' ? 'in' : 'out');
  }, [phase]);
  if (phase === null) return null;

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const host = col.current?.closest<HTMLElement>('.win'), r = col.current?.getBoundingClientRect();
    if (e.button !== 0 || !host || !r) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x0: e.clientX, right: r.right + e.clientX - r.left, w: r.width, moved: false, host };
    html().classList.add('side-resizing');
    html().style.setProperty('--rail-cursor', agentCursor(r.width));
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || (!d.moved && Math.abs(e.clientX - d.x0) < 3)) return;
    d.moved = true;
    d.w = agentWidth(d.right - e.clientX);
    d.host.style.setProperty('--agent-user', `${d.w}px`);
    html().style.setProperty('--rail-cursor', agentCursor(d.w));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    html().classList.remove('side-resizing');
    if (d.moved) keepAgentWidth(d.w);
  };

  return (
    <div ref={col} className={`ya-col ${phase === 'open' ? '' : phase}`} onAnimationEnd={(e) => e.target === e.currentTarget && setPhase(phase === 'out' ? null : 'open')}>
      {phase === 'open' ? <div className="ya-grip" role="separator" aria-orientation="vertical" aria-label={t('agents.panel.grip')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onDoubleClick={() => keepAgentWidth(agentWidened(getUI().agentW))} /> : null}
      {children}
    </div>
  );
}
