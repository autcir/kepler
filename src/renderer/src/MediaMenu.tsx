// yoji's own right-click menu for a picture or video anywhere in the main window, the lightbox included:
// copy it, download it (the toast offers Reveal in Finder) or copy its address. The main process does the
// copying and saving (main/media.ts).
import { useEffect, useState, type ReactElement } from 'react';
import { I } from './icons';
import { Menu } from './Inbox';
import { bridge } from './platform';
import { toast } from './store';
import { useT } from '../../shared/i18n/react';

type Target = { x: number; y: number; url: string; kind: 'image' | 'video' };

/** Pictures smaller than this (emoji, avatars, icons) keep the ordinary right-click. */
const MIN_SIDE = 40;

function mediaAt(e: MouseEvent): Target | null {
  const el = (e.target as Element | null)?.closest?.('img, video');
  if (!el || el.closest('.pop, [data-dl]')) return null;
  if (el instanceof HTMLVideoElement) {
    const url = el.currentSrc || el.src;
    return url ? { x: e.clientX, y: e.clientY, url, kind: 'video' } : null;
  }
  const img = el as HTMLImageElement, box = img.getBoundingClientRect();
  if (!img.currentSrc || Math.min(box.width, box.height) < MIN_SIDE) return null;
  return { x: e.clientX, y: e.clientY, url: img.currentSrc, kind: 'image' };
}

export function MediaMenu(): ReactElement | null {
  const t = useT();
  const [at, setAt] = useState<Target | null>(null);
  useEffect(() => {
    const open = (e: MouseEvent) => {
      const target = mediaAt(e);
      if (!target) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setAt(target);
    };
    document.addEventListener('contextmenu', open, true);
    return () => document.removeEventListener('contextmenu', open, true);
  }, []);
  if (!at) return null;
  const image = at.kind === 'image';
  const web = /^https?:/i.test(at.url), saveable = /^https:/i.test(at.url) || at.url.startsWith('data:');
  const sections = [
    [
      ...(image || saveable ? [{ label: t(image ? 'shell.media.copyImage' : 'shell.media.copyVideo'), icon: I.copy, keys: [], run: () => bridge.copyMedia(at.url, at.kind, at.x, at.y) }] : []),
      ...(saveable ? [{ label: t(image ? 'shell.media.downloadImage' : 'shell.media.downloadVideo'), icon: I.download, keys: [], run: () => bridge.downloadMedia(at.url, at.kind) }] : []),
    ],
    ...(web ? [[{ label: t(image ? 'shell.media.copyImageAddress' : 'shell.media.copyVideoAddress'), icon: I.link, keys: [], run: () => void navigator.clipboard.writeText(at.url).then(() => toast(t('tasks.link.copied'), false, 'success'), () => toast(t('tasks.link.copyFailed'), false, 'error')) }]] : []),
  ].filter((s) => s.length);
  return <Menu x={at.x} y={at.y} sections={sections} onClose={() => setAt(null)} className="media-menu" />;
}
