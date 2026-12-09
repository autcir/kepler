// Kepler Agent's way in on Mac: a row under each Agents chat's composer, at its bottom-right edge. The small blossom-and-
// "Agent" button toggles the panel like ⌘J, and reads as active only while the panel is on screen. To its left, chips for
// the most recent Kepler Agent chats, at most RECENT_CHATS, the newest next to the button: a click opens that chat in the
// panel. Each chip is drawn by the button's own class, so it is the button's size. When the row runs out of room under a
// narrow composer, chips leave from the oldest end instead of shrinking. Like an inbox item, a chip clears with
// the × that opens a slot of its own after the title on hover or focus, a middle-click, ⌫, or Clear, Clear others and
// Clear all on a right-click, with Undo in a toast; the chat itself stays (agentChips.ts). After a clear by the × or a
// middle-click, an empty gap holds the chip's place until the pointer leaves the row or rests on it for HOLD_REST, as
// Chrome holds its tabs, so a quick second click never lands on the next chip; a pointer that stays still (or a Mac that
// stops sending it moves, as under a screenshot) never leaves a hole in the row. ⌫ and the menu let the row settle at once. While this row is on screen the
// minimized dock (AgentPill) stays hidden, so the chats sit here instead of above the composer.
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { AgentMark, Mark } from './AgentMark';
import { clearChips, restoreChips, useClearedChips } from './agentChips';
import { agentPanelShown, agentToggled } from './agentDismiss';
import { chatMark, useAgentTabs } from './agentTabs';
import { pushUndoStep, useAgentConn } from './data';
import { I } from './icons';
import { Menu } from './Inbox';
import { setUI, toast, useUI } from './store';
import { answering, setAgentChat, useAgentChat, useAgentChats, useAgentMessages } from '../../shared/agentClient';
import { keyText } from './platform';
import { favoriteAction } from './favorites';
import { yojiChatKey } from '../../shared/favorites';
import { t } from '../../shared/i18n';
import { useT } from '../../shared/i18n/react';

/** How many chat chips the row shows. */
export const RECENT_CHATS = 3;

/** The chats the row shows: the most recently active first, at most RECENT_CHATS. */
export function recentChats<T extends { updatedAt: number }>(chats: readonly T[] | undefined): T[] {
  return [...(chats ?? [])].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, RECENT_CHATS);
}

/** The chips, left to right: the most recent chats less the ones you cleared, whose slots stay empty, oldest first. */
export function chipChats<T extends { _id: string; updatedAt: number }>(chats: readonly T[] | undefined, cleared: readonly string[]): T[] {
  return recentChats(chats).filter((c) => !cleared.includes(c._id)).reverse();
}

/** How long the pointer may rest on the row after a clear by the pointer before its gaps close anyway, in ms. */
export const HOLD_REST = 1000;

/** The width a chip gains on hover or focus to open the slot for its × (AgentPanel.css). */
export const X_SLOT = 18;

/** Puts away each chip that runs past the row's left edge, the oldest first since they lie oldest-first from the left.
 * A chip's place is taken at rest, less any × slot open at or right of it, and the row keeps one X_SLOT free, so the
 * chip you hover can widen without pushing another out or the row refitting. */
export function fitChips(row: HTMLElement): void {
  const edge = row.getBoundingClientRect().left + X_SLOT;
  let open = 0;
  for (const chip of [...row.querySelectorAll<HTMLElement>('.ya-chat')].reverse()) {
    open += chip.querySelector('.x')?.getBoundingClientRect().width ?? 0;
    chip.inert = chip.getBoundingClientRect().left + open < edge - 0.5;
  }
}

/** Clears chips at once and says so; Undo (toast or ⌘Z) brings them back. */
export function clearWithUndo(ids: readonly string[]): void {
  if (!ids.length) return;
  clearChips(ids);
  pushUndoStep(async () => (restoreChips(ids), true));
  toast(ids.length === 1 ? t('agents.chip.cleared') : t('agents.chip.clearedCount', { count: ids.length }), true);
}

export function AgentButton(): ReactElement {
  const t = useT();
  const on = agentPanelShown(useUI()), conn = useAgentConn(), chatId = useAgentChat(), tabs = useAgentTabs();
  const chats = useAgentChats(conn), working = answering(useAgentMessages(conn, chatId));
  const row = useRef<HTMLDivElement>(null), cleared = useClearedChips(), chips = chipChats(chats, cleared);
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [held, setHeld] = useState<Record<string, number>>({});
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settle = () => (clearTimeout(rest.current), setHeld({}));
  const settleAtRest = () => (clearTimeout(rest.current), (rest.current = setTimeout(settle, HOLD_REST)));
  useEffect(() => () => clearTimeout(rest.current), []);
  const clearByPointer = (chip: HTMLElement, id: string) => {
    const x = chip.querySelector('.x')!.getBoundingClientRect().width;
    setHeld((h) => ({ ...h, [id]: chip.getBoundingClientRect().width - x }));
    settleAtRest();
    clearWithUndo([id]);
  };
  useLayoutEffect(() => {
    const el = row.current!, sizes = new ResizeObserver(() => fitChips(el));
    sizes.observe(el);
    return () => sizes.disconnect();
  }, []);
  useLayoutEffect(() => fitChips(row.current!));
  const others = (id: string) => chips.filter((c) => c._id !== id).map((c) => c._id);
  return (
    <div className="ya-under" ref={row} onPointerLeave={settle} onPointerMove={Object.keys(held).length ? settleAtRest : undefined}>
      {recentChats(chats).reverse().map((c) => {
        if (cleared.includes(c._id)) return held[c._id] !== undefined ? <span key={c._id} className="ya-held" style={{ width: held[c._id] }} aria-hidden="true" /> : null;
        const shown = on && c._id === chatId;
        return (
          <button
            key={c._id}
            type="button"
            className={`ya-entry ya-chat ${shown ? 'on' : ''}`}
            aria-label={t('agents.panel.openNamed', { title: c.title })}
            aria-current={shown || undefined}
            title={c.title}
            onClick={(e) => ((e.target as Element).closest('.x') ? clearByPointer(e.currentTarget, c._id) : (setAgentChat(c._id), setUI({ agent: true, agentMin: false })))}
            onMouseDown={(e) => e.button === 1 && e.preventDefault()}
            onAuxClick={(e) => e.button === 1 && clearByPointer(e.currentTarget, c._id)}
            onKeyDown={(e) => (e.key === 'Backspace' || e.key === 'Delete') && (e.preventDefault(), clearWithUndo([c._id]))}
            onContextMenu={(e) => (e.preventDefault(), setMenu({ x: e.clientX, y: e.clientY, id: c._id }))}
          >
            <Mark mark={chatMark(c._id, c, tabs, shown)} />
            <span className="t">{c.title}</span>
            <span className="x" title={t('agents.inflight.clear')} aria-hidden="true">{I.x}</span>
          </button>
        );
      })}
      <button type="button" className={`ya-entry ${on ? 'on' : ''}`} aria-label="Kepler Agent" aria-pressed={on} title={keyText('Kepler Agent  ⌘J')} onClick={() => setUI(agentToggled)}>
        <AgentMark size={14} live={working} />
        <span>{t('agents.chip.agent')}</span>
      </button>
      {menu ? (
        <Menu
          x={menu.x}
          y={menu.y}
          sections={[[
            { label: t('agents.inflight.clear'), icon: I.x, keys: [], run: () => clearWithUndo([menu.id]) },
            ...(others(menu.id).length ? [{ label: t('agents.chip.clearOthers'), icon: I.x, keys: [], run: () => clearWithUndo(others(menu.id)) }] : []),
            { label: t('agents.chip.clearAll'), icon: I.x, keys: [], run: () => clearWithUndo(chips.map((c) => c._id)) },
          ], [favoriteAction(yojiChatKey(menu.id))]]}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </div>
  );
}
