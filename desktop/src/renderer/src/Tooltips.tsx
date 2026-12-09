// No hover labels: `title` attributes would show as native tooltips, so each one becomes the
// element's accessible name instead (label only, without the shortcut) the first time it's hovered.
// An element marked data-keep-title keeps its label: an Agents tab, whose chat name is often cut short.
import { useEffect } from 'react';

export function NoTooltips(): null {
  useEffect(() => {
    const over = (e: MouseEvent) => {
      const el = (e.target as Element).closest<HTMLElement>('[title]');
      if (!el || el.dataset.keepTitle !== undefined) return;
      if (!el.hasAttribute('aria-label') && !el.textContent?.trim()) el.setAttribute('aria-label', el.title.split(/\s{2,}/)[0]);
      el.removeAttribute('title');
    };
    document.addEventListener('mouseover', over, true);
    return () => document.removeEventListener('mouseover', over, true);
  }, []);
  return null;
}
