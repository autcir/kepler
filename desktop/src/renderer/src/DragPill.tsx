import type { ReactElement } from 'react';
import { dur } from '../../shared/time';
import { useModel } from './data';
import { pillPos } from './drag';
import { StatusIcon } from './icons';
import { useUI } from './store';

/** The pill that follows the pointer while a task is dragged onto the calendar. */
export function DragPill(): ReactElement | null {
  const { pill } = useUI(), m = useModel();
  const t = m.task(pill);
  if (!t) return null;
  return (
    <div
      className="dragpill"
      ref={(el) => {
        pillPos.el = el;
      }}
      style={{ left: pillPos.x, top: pillPos.y }}
    >
      <StatusIcon s={t.status} />
      <span>{t.title}</span>
      <span style={{ color: 'var(--text-3)', fontSize: 12 }}>{dur(t.length)}</span>
    </div>
  );
}
