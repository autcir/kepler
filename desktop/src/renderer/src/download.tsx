// Download for every file in chat: a button that shows on hover, and Open and Download on right-click. A download
// saves the original (asked for at that moment, so an expired link is fetched again) to ~/Downloads, numbered like a
// browser's when the name is taken; its toast offers Show in Finder, and a failed one offers Retry.
import { useState, type MouseEvent as ReactMouseEvent, type ReactElement, type ReactNode } from 'react';
import { I } from './icons';
import { Menu } from './Inbox';
import { bridge, inElectron, revealLabel } from './platform';
import { toast } from './store';
import { t } from '../../shared/i18n';
import { rich } from '../../shared/i18n/rich';
import { useT } from '../../shared/i18n/react';
import './uploads.css';

/** Saves one chat file to Downloads from `original` (its link or this device's copy), with a toast either way. */
export async function downloadFile(name: string, original: () => Promise<string>): Promise<void> {
  const retry = { label: t('agents.model.retry'), run: () => void downloadFile(name, original) };
  try {
    const from = await original();
    const done = await bridge.downloadFile(name, from.startsWith('blob:') || from.startsWith('data:') ? await (await fetch(from)).arrayBuffer() : from);
    if ('error' in done) return toast(rich(t('shell.media.downloadFailed'), { name: <b>{name}</b>, error: done.error }), false, 'error', retry);
    toast(rich(t('shell.media.downloaded'), { name: <b>{done.name}</b> }), false, 'success', inElectron ? { label: revealLabel('Show'), run: () => bridge.revealFile(done.path) } : undefined);
  } catch (e) {
    toast(rich(t('shell.media.downloadFailed'), { name: <b>{name}</b>, error: e instanceof Error ? e.message : String(e) }), false, 'error', retry);
  }
}

/**
 * A file in chat (a chip, a thumbnail or a player) with Download: a button in its corner on hover and keyboard focus,
 * and Open and Download on right-click. Clicking the file still opens it. Without `original` (nothing to download
 * yet) the file shows as it is.
 */
export function Downloadable({ name, original, onOpen, children, className = '' }: { name: string; original: (() => Promise<string>) | null; onOpen?: () => void; children: ReactNode; className?: string }): ReactElement {
  const t = useT();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  if (!original) return <>{children}</>;
  const save = () => void downloadFile(name, original);
  const context = (e: ReactMouseEvent) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY });
  };
  const sections = [...(onOpen ? [[{ label: t('agents.panel.open'), icon: I.external, keys: [], run: onOpen }]] : []), [{ label: t('agents.canvas.download'), icon: I.download, keys: [], run: save }]];
  return (
    <div className={`dl ${className}`} data-dl onContextMenu={context}>
      {children}
      <button type="button" className="dl-btn" title={t('agents.canvas.downloadName', { name })} aria-label={t('agents.canvas.downloadName', { name })} onClick={save}>{I.download}</button>
      {menu ? <Menu x={menu.x} y={menu.y} sections={sections} onClose={() => setMenu(null)} /> : null}
    </div>
  );
}
