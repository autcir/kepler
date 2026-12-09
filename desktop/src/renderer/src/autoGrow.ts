// Chat composers grow like Capy's: one line to start, a line more as you type or paste, up to 40% of the pane, then
// they scroll inside. The message list above stays pinned to its newest message while the composer takes room from it.
import { useEffect, useLayoutEffect, type RefObject } from 'react';

const CAP = 0.4;

/** Sizes a textarea to its text, capped at 40% of the pane it sits in (the closest `pane`: an article, aside or section). */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string, pane = 'article, aside, section'): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const cap = Math.max(40, Math.round((el.closest(pane)?.clientHeight ?? window.innerHeight) * CAP));
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, cap)}px`;
      el.style.overflowY = el.scrollHeight > cap ? 'auto' : 'hidden';
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [ref, value, pane]);
}

/** Keeps a scrolling list at its bottom when its own size changes (a growing composer), if it was at the bottom before: a chat put back above its end stays there. */
export function useStickToBottom(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const atEnd = () => el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    let bottom = atEnd();
    const onScroll = () => (bottom = atEnd());
    const ro = new ResizeObserver(() => {
      if (bottom) el.scrollTop = el.scrollHeight;
    });
    el.addEventListener('scroll', onScroll, { passive: true });
    ro.observe(el);
    return () => (el.removeEventListener('scroll', onScroll), ro.disconnect());
  }, [ref]);
}
