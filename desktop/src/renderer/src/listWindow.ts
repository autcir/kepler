// Long lists draw only the rows near their viewport, so a list of hundreds mounts, updates and scrolls like a short one.
// Each row is measured once it has been drawn (rows that were never drawn count as \`estimate\`), and spacers above and
// below stand in for the rest, so the scrollbar and scroll position stay as if every row were there.
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

export interface ListWindow {
  start: number;
  end: number;
  /** Height of the rows above \`start\` and below \`end\`, for the spacers. */
  before: number;
  after: number;
  /** Scrolls the least needed to show row \`index\`, as scrollIntoView({ block: 'nearest' }) would. */
  reveal: (index: number) => void;
}

/** Rows drawn while the list has no height to go by (before layout, or in tests). */
const UNMEASURED_ROWS = 40;

/** Rows of \`list\` whose elements carry data-\`attr\` = their key; \`keys\` are in display order. */
export function useListWindow(list: RefObject<HTMLElement | null>, keys: readonly string[], { estimate, attr = 'id', overscan = 800 }: { estimate: number; attr?: string; overscan?: number }): ListWindow {
  const heights = useRef(new Map<string, number>()).current;
  const [view, setView] = useState({ top: 0, height: 0 });
  const offsets = new Array<number>(keys.length + 1);
  offsets[0] = 0;
  for (let i = 0; i < keys.length; i++) offsets[i + 1] = offsets[i] + (heights.get(keys[i]) ?? estimate);
  const total = offsets[keys.length];

  let start = 0, end = Math.min(keys.length, UNMEASURED_ROWS);
  if (view.height > 0) {
    const lo = view.top - overscan, hi = view.top + view.height + overscan;
    start = 0;
    while (start < keys.length && offsets[start + 1] <= lo) start++;
    end = start;
    while (end < keys.length && offsets[end] < hi) end++;
  }
  const drawn = useRef({ lo: 0, hi: 0 });
  drawn.current = { lo: offsets[start], hi: offsets[end] };

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const sync = () => {
      const { lo, hi } = drawn.current, top = el.scrollTop, height = el.clientHeight;
      if (height !== view.height || (top - overscan / 2 < lo && lo > 0) || (top + height + overscan / 2 > hi && hi < total)) setView({ top, height });
    };
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', sync);
      ro.disconnect();
    };
  });

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const rows = [...el.querySelectorAll<HTMLElement>(':scope > [data-' + attr + ']')];
    let changed = false;
    for (let i = 0; i < rows.length; i++) {
      const key = rows[i].dataset[attr]!, next = rows[i + 1];
      const h = next ? next.offsetTop - rows[i].offsetTop : rows[i].offsetHeight + parseFloat(getComputedStyle(rows[i]).marginTop || '0');
      if (h > 0 && heights.get(key) !== h) {
        heights.set(key, h);
        changed = true;
      }
    }
    if (changed) setView((v) => ({ ...v }));
  });

  const reveal = (index: number) => {
    const el = list.current;
    if (!el || index < 0 || index >= keys.length) return;
    const base = parseFloat(getComputedStyle(el).paddingTop) || 0;
    const top = base + offsets[index], bottom = base + offsets[index + 1];
    if (top < el.scrollTop) el.scrollTop = top;
    else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
    else return;
    setView({ top: el.scrollTop, height: el.clientHeight });
  };

  return { start, end, before: offsets[start], after: total - offsets[end], reveal };
}
