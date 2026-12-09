// Sidebar rows that step down as the sidebar narrows (a drag on its edge, SideRail.tsx). A row with data-steps="n" has
// n states, from the fullest to the most compact: an element with class noK is hidden at step K (styles.css). Each
// row shows the fullest step that fits whole; at the last step its title ellipsizes and the accessories stay whole.
// A step's width is measured from the row itself at its natural size, so the breakpoints follow the real text.
import { useEffect, useLayoutEffect, type RefObject } from 'react';

/** The fullest step whose natural width fits the room, else the most compact one. */
export const pickStep = (need: readonly number[], room: number): number => {
  const i = need.findIndex((w) => w <= room);
  return i < 0 ? need.length - 1 : i;
};

let fonts = 0;
const measured = new WeakMap<HTMLElement, { key: string; need: number[] }>();

/** A row's natural width at each step, measured once per text (and per font load). */
function needs(row: HTMLElement): number[] {
  const key = fonts + '|' + row.textContent;
  const hit = measured.get(row);
  if (hit?.key === key) return hit.need;
  const width = row.style.width;
  row.style.width = 'max-content';
  const need = Array.from({ length: Number(row.dataset.steps) }, (_, i) => {
    row.dataset.step = String(i);
    return row.getBoundingClientRect().width;
  });
  row.style.width = width;
  measured.set(row, { key, need });
  return need;
}

export function fitSidebar(side: HTMLElement): void {
  const rows = [...side.querySelectorAll<HTMLElement>('[data-steps]')];
  const steps = rows.map((row) => pickStep(needs(row), row.getBoundingClientRect().width));
  rows.forEach((row, i) => (row.dataset.step = String(steps[i])));
}

/** Keeps the sidebar's rows fitted as it resizes (every frame of a drag), re-renders, or a font loads. */
export function useSideFit(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    if (ref.current) fitSidebar(ref.current);
  });
  useEffect(() => {
    const side = ref.current;
    if (!side) return;
    const fit = () => fitSidebar(side);
    const reload = () => {
      fonts++;
      fit();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(side);
    document.fonts.addEventListener('loadingdone', reload);
    return () => {
      ro.disconnect();
      document.fonts.removeEventListener('loadingdone', reload);
    };
  }, [ref]);
}
