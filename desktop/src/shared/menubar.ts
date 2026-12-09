// What the menu bar item and session notifications say, ported from renderMenubar() and
// simulateNotif() in the mockup.
import type { Model } from './model';
import { dur, nowMin, range, trunc, tshort } from './time';
import type { Session } from './types';
import { t } from './i18n';

export type TrayIcon = { kind: 'pie'; color: string; fraction: number } | { kind: 'glyph' };

export function trayState(m: Model | null): { title: string; icon: TrayIcon } {
  if (!m) return { title: t('shell.tray.nothing'), icon: { kind: 'glyph' } };
  const { cur, next } = m.curNext(), nm = nowMin();
  if (cur)
    return {
      title: t('shell.tray.titleNow', { name: trunc(m.sessionName(cur), 26), time: dur(cur.end - nm) }),
      icon: { kind: 'pie', color: m.sessionColor(cur), fraction: (nm - cur.start) / (cur.end - cur.start) },
    };
  if (next) return { title: t('shell.tray.titleNext', { name: trunc(m.sessionName(next), 22), time: tshort(next.start) }), icon: { kind: 'pie', color: m.sessionColor(next), fraction: 0 } };
  const oc = m.overCount();
  return { title: oc ? t('shell.nav.overdue', { count: oc }) : t('shell.tray.nothing'), icon: { kind: 'glyph' } };
}

export function sessionNotice(m: Model, s: Session): { title: string; body: string } {
  const ts = m.tasksIn(s), tag = s.tag || ts[0]?.tags[0];
  return {
    title: t('shell.session.startsNow', { name: m.sessionName(s) }),
    body: `${range(s.start, s.end)}${ts.length > 1 ? ` · ${t('settings.tags.nTasks', { count: ts.length })}` : ''}${tag ? ` · ${tag}` : ''}`,
  };
}
