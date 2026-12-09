// The project icon picker: a live preview, icon search, a grid of icons and the color row.
// Every pick applies at once; Escape or a click outside closes it.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { iconName, searchProjectIcons } from '../../shared/projectIcons';
import { recolorProject, setProjectIcon, TAG_COLORS } from './actions';
import { useModel } from './data';
import { I, ProjectIcon } from './icons';
import './ProjectIconPicker.css';
import { useT } from '../../shared/i18n/react';

const COLS = 9;
const WIDTH = 312;

type Open = { id: string; anchor: Element | null } | null;
let open: Open = null;
const listeners = new Set<() => void>();
const setOpen = (o: Open) => {
  open = o;
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Opens the picker under `anchor`, or under the project's sidebar icon when there is none. Clicking the same anchor again closes it. */
export function openIconPicker(id: string, anchor?: Element | null): void {
  if (anchor && open?.anchor === anchor) return setOpen(null);
  setOpen({ id, anchor: anchor ?? document.querySelector(`.nav.projects [data-project="${CSS.escape(id)}"] .pj-ib`) });
}

/** The project whose picker is open, if any. */
export const usePickerProject = (): string | null => useSyncExternalStore(subscribe, () => open?.id ?? null);

export function ProjectIconPickerHost(): ReactElement | null {
  const o = useSyncExternalStore(subscribe, () => open);
  return o ? <Picker key={o.id} id={o.id} anchor={o.anchor} /> : null;
}

function Picker({ id, anchor }: { id: string; anchor: Element | null }): ReactElement | null {
  const t = useT();
  const p = useModel().project(id);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  const keys: string[] = q.trim() ? searchProjectIcons(q) : ['', ...searchProjectIcons('')];
  const [at, setAt] = useState(() => Math.max(0, keys.indexOf(p?.icon ?? '')));
  const [hover, setHover] = useState<{ icon?: string; color?: string }>({});
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const close = () => setOpen(null);

  useLayoutEffect(() => {
    const h = root.current?.offsetHeight ?? 420;
    const r = anchor?.getBoundingClientRect();
    if (!r) return setPos({ left: (window.innerWidth - WIDTH) / 2, top: Math.max(8, window.innerHeight * 0.15) });
    const top = r.bottom + h + 8 < window.innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6);
    setPos({ left: Math.max(8, Math.min(r.left - 6, window.innerWidth - WIDTH - 8)), top });
  }, [anchor]);
  useEffect(() => {
    input.current?.focus();
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !anchor?.contains(t)) close();
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [anchor]);
  useEffect(() => {
    if (!p) close();
  }, [p]);
  useLayoutEffect(() => {
    grid.current?.querySelector('.ipk-cell.at')?.scrollIntoView({ block: 'nearest' });
  }, [at, q]);

  if (!p) return null;
  const cur = p.icon ?? '';
  const color = hover.color ?? p.color;
  const shown = hover.icon ?? keys[at] ?? cur;
  const colors = TAG_COLORS.includes(p.color) ? TAG_COLORS : [p.color, ...TAG_COLORS];
  const pick = (k: string) => {
    if (k !== cur) setProjectIcon(id, k);
  };

  return createPortal(
    <div
      ref={root}
      className="pop ipk"
      role="dialog"
      aria-label={t('tasks.iconPicker.title')}
      style={{ width: WIDTH, ...pos }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') return e.preventDefault(), close();
        if ((e.target as HTMLElement).closest('.ipk-colors')) return;
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[e.key];
        if (step && keys.length) {
          e.preventDefault();
          setHover({});
          return setAt(Math.max(0, Math.min(keys.length - 1, at + step)));
        }
        if (e.key === 'Enter' && keys[at] !== undefined) {
          e.preventDefault();
          pick(keys[at]);
          close();
        }
      }}
    >
      <div className="ipk-head">
        <span className="ipk-prev" style={{ ['--c' as string]: color }}>
          <ProjectIcon c={color} icon={shown} size={20} />
        </span>
        <span className="ipk-names">
          <b>{p.name}</b>
          <span>{t(iconName(shown))}</span>
        </span>
      </div>
      <label className="ipk-search">
        {I.search}
        <input
          ref={input}
          value={q}
          placeholder={t('tasks.iconPicker.search')}
          aria-label={t('tasks.iconPicker.search')}
          spellCheck={false}
          onChange={(e) => {
            setQ(e.target.value);
            setAt(0);
            setHover({});
          }}
        />
      </label>
      <div ref={grid} className="ipk-grid" role="listbox" aria-label={t('tasks.iconPicker.grid')} onMouseLeave={() => setHover({})}>
        {keys.map((k, i) => (
          <button
            key={k || 'default'}
            type="button"
            tabIndex={-1}
            role="option"
            aria-label={t(iconName(k))}
            aria-selected={k === cur}
            className={`ipk-cell ${i === at ? 'at' : ''} ${k === cur ? 'on' : ''}`}
            onMouseEnter={() => setHover({ icon: k })}
            onClick={() => {
              setAt(i);
              pick(k);
            }}
          >
            <ProjectIcon c={k === cur ? p.color : 'var(--text-2)'} icon={k} size={18} />
          </button>
        ))}
        {keys.length ? null : <div className="ipk-empty">{t('tasks.iconPicker.none')}</div>}
      </div>
      <div className="ipk-colors" role="listbox" aria-label={t('tasks.iconPicker.color')} onMouseLeave={() => setHover({})}>
        {colors.map((c, i) => (
          <button
            key={c}
            type="button"
            role="option"
            aria-label={t('tasks.iconPicker.colorN', { n: i + 1 })}
            aria-selected={c === p.color}
            className={`ipk-swatch ${c === p.color ? 'on' : ''}`}
            style={{ ['--c' as string]: c }}
            onMouseEnter={() => setHover({ color: c })}
            onClick={() => c !== p.color && recolorProject(id, c)}
          />
        ))}
      </div>
    </div>,
    document.body,
  );
}
