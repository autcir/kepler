// Split view (beta, Settings → General): drag a tab into the view to see it beside the one you're on. The two tabs show
// side by side, or stacked when dropped near the top or bottom, with a divider between them to resize (double-click it
// for half and half). One pane is focused: it's the active tab, and runs on the live UI as a single view does. The other
// draws its own tab from that tab's saved view (PaneUI), and a click, or Tab, into it makes it the focused one, the way
// picking its tab would; ⌘⌥ and an arrow moves between them. To get out: drag a pane's grip back to the tab bar, close
// it with the grip's ×, close either tab, or press Escape while dragging to drop nothing. A window too narrow (or short)
// for two panes at their minimum shows only the focused one, and the split comes back when there's room again.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactElement, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { getTabsState, getTabView, selectTab, subscribeTabs, useTabs } from './Tabs';
import { routeKey, type TabRoute, type TabView } from './tabsModel';
import { PaneUI, useUI, type UI } from './store';
import { getSplit, setPairedTab, setSplit, setSplitHost, useLiveTab, useSplit } from './splitBridge';
import { clampRatio, dropTab, followTabs, partnerOf, paneToward, ratioAt, restoreSplit, splitRoom, splitShown, unsplit, zoneAt, SPLIT_STORAGE_KEY, type SplitAxis, type SplitZone } from './splitModel';
import './Split.css';
import { useT } from '../../shared/i18n/react';

const tabKeys = (): string[] => getTabsState().tabs.map(routeKey);

let known = tabKeys();
try {
  setSplit(restoreSplit(globalThis.localStorage?.getItem(SPLIT_STORAGE_KEY) ?? null, known));
} catch {}
subscribeTabs(() => {
  const next = tabKeys(), split = getSplit(), followed = followTabs(split, known, next);
  known = next;
  if (followed !== split) setSplit(followed);
});

/** A tab or a pane being dragged over the view: the side it would land on, or the tab bar (a pane, to unsplit). */
interface Drag {
  kind: 'tab' | 'pane';
  key: string;
  title: string;
  zone: SplitZone | 'tabs' | null;
  over: boolean;
}

const closeIcon = (
  <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
    <path d="m3.5 3.5 5 5m0-5-5 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const tabTitle = (key: string): string => document.querySelector(`.tabs-tab[data-tab="${CSS.escape(key)}"] .tabs-label`)?.textContent ?? '';

export interface SplitViewProps {
  /** The page a UI shows (the app's page switch). */
  page: (ui: UI) => ReactNode;
  /** The UI a tab that isn't focused draws from: its page and its saved view. */
  paneUI: (route: TabRoute, view: TabView | undefined) => UI;
}

export function SplitView({ page, paneUI }: SplitViewProps): ReactElement {
  const t = useT();
  const tabs = useTabs(), split = useSplit(), liveUI = useUI(), liveTab = useLiveTab();
  const keys = tabs.tabs.map(routeKey);
  const live = liveTab && keys.includes(liveTab) ? liveTab : tabs.active;
  const root = useRef<HTMLDivElement>(null), chip = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ row: true, column: true });
  const [drag, setDrag] = useState<Drag | null>(null);
  const shown = splitShown(split, live, keys, room);
  const panes = shown ? [split.a, split.b] : [live];

  // Each pane keeps its element while it shows the same tab, so switching focus never remounts a page; a single view
  // keeps the element of the pane that was focused, as switching tabs does today.
  const ids = useRef<{ map: Record<string, string>; live: string }>({ map: {}, live: 'x' });
  const prev = ids.current, map: Record<string, string> = {};
  for (const key of panes) if (prev.map[key]) map[key] = prev.map[key];
  const free = (): string => (Object.values(map).includes('x') ? 'y' : 'x');
  if (!map[live]) map[live] = Object.values(map).includes(prev.live) ? free() : prev.live;
  for (const key of panes) if (!map[key]) map[key] = free();
  const entering = useRef(new Set<string>()), mounted = useRef(false);
  if (mounted.current && shown) for (const key of panes) if (!Object.values(prev.map).includes(map[key])) entering.current.add(map[key]);
  ids.current = { map, live: map[live] };

  const frozen = useRef(new Map<string, { live: UI; view: TabView | undefined; ui: UI }>());
  const uiOf = (key: string): UI => {
    const route = tabs.tabs.find((r) => routeKey(r) === key), view = getTabView(key), hit = frozen.current.get(key);
    if (!route) return liveUI;
    if (hit && hit.live === liveUI && hit.view === view) return hit.ui;
    const ui = paneUI(route, view);
    frozen.current.set(key, { live: liveUI, view, ui });
    return ui;
  };
  for (const key of frozen.current.keys()) if (!panes.includes(key) || key === live) frozen.current.delete(key);

  const now = useRef({ shown, live, room, split });
  now.current = { shown, live, room, split };
  const dragRef = useRef<Drag | null>(null), cancelled = useRef(false);
  const putDrag = (next: Drag | null) => {
    const was = dragRef.current;
    dragRef.current = next;
    if (was?.zone !== next?.zone || was?.over !== next?.over || was?.title !== next?.title || !was !== !next) setDrag(next);
  };
  const place = (x: number, y: number) => {
    const r = root.current?.getBoundingClientRect();
    if (r && chip.current) chip.current.style.transform = `translate3d(${Math.round(Math.min(x - r.left, r.width - 180))}px, ${Math.round(Math.min(y - r.top, r.height - 48))}px, 0)`;
  };
  /** Where a drag at (x, y) lands: a side of the view, the tab bar for a pane, or nowhere. */
  const target = (x: number, y: number, kind: Drag['kind']): Pick<Drag, 'zone' | 'over'> => {
    const r = root.current?.getBoundingClientRect();
    if (!r || x < r.left || x > r.right || y > r.bottom) return { zone: null, over: false };
    if (y < r.top + 6) return kind === 'pane' && y >= r.top - 48 ? { zone: 'tabs', over: true } : { zone: null, over: false };
    return { zone: zoneAt(r.width, r.height, x - r.left, y - r.top, now.current.room), over: true };
  };
  const land = (key: string, zone: Drag['zone']): boolean => {
    const { split: s, shown: on, live: at } = now.current;
    if (!zone) return false;
    const next = zone === 'tabs' ? (s && on ? unsplit(s, key) : null) : dropTab(s, on, tabKeys(), at, key, zone);
    if (!next) return false;
    setSplit(next.split);
    selectTab(next.active);
    return true;
  };

  useLayoutEffect(() => {
    mounted.current = true;
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const next = splitRoom(el.clientWidth, el.clientHeight);
      setRoom((was) => (was.row === next.row && was.column === next.column ? was : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setPairedTab(shown ? partnerOf(split, live) : null);
  }, [shown, split, live]);
  useEffect(() => () => setPairedTab(null), []);

  useEffect(() => {
    document.querySelector('.tabs-strip')?.classList.toggle('split-target', drag?.zone === 'tabs');
  }, [drag?.zone]);

  useEffect(() => {
    setSplitHost({
      move: (x, y, key, title) => {
        const t = target(x, y, 'tab');
        putDrag(t.over ? { kind: 'tab', key, title, ...t } : null);
        if (t.over) place(x, y);
        return t.over;
      },
      drop: (key) => {
        const d = dragRef.current;
        putDrag(null);
        return !!d && land(key, d.zone);
      },
      cancel: () => putDrag(null),
    });
    return () => setSplitHost(null);
  }, []);

  useEffect(() => {
    const focus = (key: string) => {
      flushSync(() => selectTab(key));
      root.current?.querySelector<HTMLElement>('.split-pane.live')?.focus({ preventScroll: true });
    };
    const inactive = (t: EventTarget | null): string | null => {
      const pane = t instanceof Element ? t.closest('.split-pane:not(.live)') : null;
      return pane && root.current?.contains(pane) ? pane.getAttribute('data-tab') : null;
    };
    let tabbed = -Infinity;
    const onDown = (e: PointerEvent) => {
      const key = inactive(e.target);
      if (key) flushSync(() => selectTab(key));
    };
    const onFocus = (e: FocusEvent) => {
      const key = performance.now() - tabbed < 400 ? inactive(e.target) : null;
      if (key) flushSync(() => selectTab(key));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') tabbed = performance.now();
      if (e.key === 'Escape' && dragRef.current?.kind === 'pane') {
        e.preventDefault();
        e.stopPropagation();
        cancelled.current = true;
        putDrag(null);
        return;
      }
      const { split: s, shown: on, live: at } = now.current;
      if (!on || !s || !(e.metaKey || e.ctrlKey) || !e.altKey || e.shiftKey || e.repeat) return;
      const next = paneToward(s, at, e.key);
      if (!next) return;
      e.preventDefault();
      e.stopPropagation();
      focus(next);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('focusin', onFocus, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('focusin', onFocus, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);

  const onGripDown = (event: ReactPointerEvent<HTMLDivElement>, key: string) => {
    if (event.button !== 0 || (event.target as Element).closest('button')) return;
    event.preventDefault();
    const grip = event.currentTarget, startX = event.clientX, startY = event.clientY, pointer = event.pointerId;
    let started = false;
    cancelled.current = false;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      if (!started && Math.hypot(e.clientX - startX, e.clientY - startY) < 4) return;
      if (!started) {
        started = true;
        grip.setPointerCapture(pointer);
      }
      if (cancelled.current) return;
      putDrag({ kind: 'pane', key, title: tabTitle(key), ...target(e.clientX, e.clientY, 'pane') });
      place(e.clientX, e.clientY);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', end);
      grip.removeEventListener('pointercancel', end);
      const d = dragRef.current;
      putDrag(null);
      if (d && e.type === 'pointerup') land(key, d.zone);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  };

  const axis: SplitAxis = shown ? split.axis : 'row';
  const onDividerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const el = root.current;
    if (event.button !== 0 || !el || !shown) return;
    event.preventDefault();
    const bar = event.currentTarget, r = el.getBoundingClientRect(), size = axis === 'row' ? r.width : r.height, start = axis === 'row' ? r.left : r.top;
    let ratio = split.ratio, frame = 0;
    bar.setPointerCapture(event.pointerId);
    el.classList.add('resizing');
    const move = (e: PointerEvent) => {
      ratio = ratioAt((axis === 'row' ? e.clientX : e.clientY) - start, size, axis);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => el.style.setProperty('--split-a', String(ratio)));
    };
    const end = () => {
      cancelAnimationFrame(frame);
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', end);
      bar.removeEventListener('pointercancel', end);
      el.classList.remove('resizing');
      const s = getSplit();
      if (s) setSplit({ ...s, ratio });
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  };
  const onDividerKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const el = root.current;
    if (!shown || !el) return;
    const size = axis === 'row' ? el.clientWidth : el.clientHeight, back = axis === 'row' ? 'ArrowLeft' : 'ArrowUp', on = axis === 'row' ? 'ArrowRight' : 'ArrowDown';
    const ratio = event.key === back ? split.ratio - 0.02 : event.key === on ? split.ratio + 0.02 : event.key === 'Enter' ? 0.5 : null;
    if (ratio === null) return;
    event.preventDefault();
    setSplit({ ...split, ratio: clampRatio(ratio, size, axis) });
  };

  const rowSide = useRef<'start' | 'end'>('start'), columnSide = useRef<'start' | 'end'>('start');
  const zone = drag?.zone;
  if (zone === 'left' || zone === 'right') rowSide.current = zone === 'left' ? 'start' : 'end';
  if (zone === 'top' || zone === 'bottom') columnSide.current = zone === 'top' ? 'start' : 'end';
  const note = !drag?.over ? '' : zone === 'tabs' ? t('shell.split.backToTabs') : zone ? drag.title : t('shell.split.widen');

  return (
    <div className={`split ${shown ? `on split-${axis}` : ''} ${drag ? 'dragging' : ''}`} ref={root} style={{ '--split-a': shown ? split.ratio : 0.5 } as CSSProperties}>
      {[...panes].sort((p, q) => map[p].localeCompare(map[q])).map((key) => {
        const isLive = key === live, ui = isLive ? liveUI : uiOf(key), id = map[key];
        const side = shown ? (key === split.a ? 'a' : 'b') : '';
        return (
          <div key={id} className={`split-pane ${isLive ? 'live' : ''} ${side} ${drag?.kind === 'pane' && drag.key === key && drag.zone ? 'lifting' : ''}`} data-tab={key} tabIndex={shown ? -1 : undefined} aria-label={shown ? (isLive ? t('shell.split.focused', { title: tabTitle(key) || t('shell.split.tab') }) : tabTitle(key) || t('shell.split.tab')) : undefined}
            data-enter={entering.current.has(id) ? (side === 'a' ? (axis === 'row' ? 'left' : 'top') : axis === 'row' ? 'right' : 'bottom') : undefined}
            onAnimationEnd={(e) => { if (e.target === e.currentTarget) entering.current.delete(id); }}>
            <PaneUI.Provider value={isLive ? null : ui}>{page(ui)}</PaneUI.Provider>
            {shown ? (
              <div className="split-grip" title={t('shell.split.grip')} onPointerDown={(e) => onGripDown(e, key)}>
                <i />
                <button type="button" aria-label={t('shell.split.close')} title={t('shell.split.close')} onClick={() => {
                  const s = getSplit();
                  if (!s) return;
                  const next = unsplit(s, key);
                  setSplit(next.split);
                  selectTab(next.active);
                }}>{closeIcon}</button>
              </div>
            ) : null}
          </div>
        );
      })}
      {shown ? (
        <div className="split-divider" role="separator" aria-orientation={axis === 'row' ? 'vertical' : 'horizontal'} aria-label={t('shell.split.resize')} aria-valuenow={Math.round(split.ratio * 100)} aria-valuemin={0} aria-valuemax={100} tabIndex={0}
          title={t('shell.split.divider')} onPointerDown={onDividerDown} onDoubleClick={() => setSplit({ ...split, ratio: 0.5 })} onKeyDown={onDividerKey} />
      ) : null}
      <div className={`split-layer ${drag?.over ? 'on' : ''}`} aria-hidden="true">
        <div className={`split-ghost ghost-row ${rowSide.current} ${zone === 'left' || zone === 'right' ? 'on' : ''}`} />
        <div className={`split-ghost ghost-column ${columnSide.current} ${zone === 'top' || zone === 'bottom' ? 'on' : ''}`} />
        <div className="split-chip" ref={chip}><span className={zone && zone !== 'tabs' ? '' : 'muted'}>{note}</span></div>
      </div>
    </div>
  );
}
