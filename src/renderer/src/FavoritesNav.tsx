// The sidebar's Favorites, above Projects: your favorite agent conversations, each with its face, its title and the
// state badge the Agents list gives it. A click opens the conversation on its own (openFavorite); a drag reorders the
// list; a right-click opens or removes it. Hidden while no favorite has a conversation to show.
import { useEffect, useState, useSyncExternalStore, type ReactElement } from 'react';
import { favoriteNeeds, favoriteRows, type FavoriteRow } from '../../shared/favorites';
import { useCapyChatsFrom } from '../../shared/integrations';
import { captainNeed, type Captain } from '../../shared/captains';
import type { Chat } from '../../shared/agents';
import type { CapyChat } from '../../shared/agentsPanel';
import { useAgentChat, useAgentChats } from '../../shared/agentClient';
import { AgentMark, Mark } from './AgentMark';
import { ChatFace } from './AgentsBeta';
import { ChatBadge } from './agentsUi';
import { chatMark, useAgentTabs } from './agentTabs';
import { CaptainFace } from './Captains';
import { useT } from '../../shared/i18n/react';
import { useAgentConn } from './data';
import { favoriteIcon, moveFavorite, openFavorite, removeFavorite, useFavorites } from './favorites';
import { I } from './icons';
import { Menu } from './Inbox';
import { useIntegrationsSource } from './integrationsData';
import { useUI } from './store';
import type { TabChat } from './Tabs';
import { CANVAS } from '../../shared/canvasAgent';

type Badge = Pick<Chat, 'state' | 'need' | 'unread'>;

/** A Captain's state as the badge Agents rows wear: needs you, working, or a reply you haven't read. */
const captainBadge = (c: Captain): Badge | null => (captainNeed(c) ? { state: 'needs', need: 'question', unread: false } : c.status === 'working' ? { state: 'working', unread: false } : c.unread ? { state: 'ready', unread: true } : null);
const capyChatBadge = (c: CapyChat): Badge | null => (c.needsYou ? { state: 'needs', need: 'question', unread: c.unread } : c.status === 'working' ? { state: 'working', unread: false } : c.unread ? { state: 'ready', unread: true } : null);

/** What the sidebar shows, kept for the tab strip, which names a favorite's page after its conversation. */
let shownTabs: TabChat[] = [];
const tabListeners = new Set<() => void>();
const subscribeTabs = (l: () => void) => (tabListeners.add(l), () => void tabListeners.delete(l));
const getTabs = () => shownTabs;
export const useFavoriteTabChats = (): TabChat[] => useSyncExternalStore(subscribeTabs, getTabs, getTabs);

export function FavoritesNav({ canvas, captains }: { canvas: readonly Chat[] | null; captains: readonly Captain[] | null }): ReactElement | null {
  const list = useFavorites(), need = favoriteNeeds(list), ui = useUI();
  const t = useT();
  const source = useIntegrationsSource(), conn = useAgentConn();
  const capyChats = useCapyChatsFrom(need.capychat ? source : null, false).chats;
  const yoji = useAgentChats(need.yoji ? conn : null) ?? null, yojiOpen = useAgentChat(), agentTabs = useAgentTabs();
  const rows = favoriteRows(list, { captains, canvas, capyChats, yoji });
  const [drop, setDrop] = useState<{ key: string; below: boolean } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; key: string } | null>(null);
  const shownOn = (r: FavoriteRow) => (r.kind === 'yoji' ? ui.agent && !ui.agentMin && yojiOpen === r.yoji._id : ui.page === 'chat' && ui.chat === r.key);
  const face = (r: FavoriteRow, size: number): ReactElement => {
    if (r.kind === 'captain') return <CaptainFace c={r.captain} size={size} plain />;
    if (r.kind === CANVAS) return <ChatFace source={CANVAS} size={size} />;
    if (r.kind === 'capychat') return <ChatFace source="capy" size={size} />;
    return <AgentMark size={size - 2} />;
  };
  const status = (r: FavoriteRow): ReactElement | null => {
    if (r.kind === 'yoji') return <Mark mark={chatMark(r.yoji._id, r.yoji, agentTabs, shownOn(r))} />;
    const b = r.kind === 'captain' ? captainBadge(r.captain) : r.kind === CANVAS ? r.chat : capyChatBadge(r.capyChat);
    return b ? <ChatBadge chat={b} /> : null;
  };
  const tabsKey = rows.map((r) => `${r.key}\n${r.title}`).join('\n');
  useEffect(() => {
    shownTabs = rows.filter((r) => r.kind !== 'yoji').map((r) => ({ key: r.key, title: r.title, icon: face(r, 16) }));
    tabListeners.forEach((l) => l());
  }, [tabsKey]);
  if (!rows.length) return null;
  return (
    <>
      <div className="side-sec">{t('shell.nav.favorites')}</div>
      <nav className="nav favs" aria-label={t('shell.nav.favorites')}>
        {rows.map((r, i) => (
          <button
            key={r.key}
            draggable
            data-favorite={r.key}
            title={r.title}
            className={`ni ${shownOn(r) ? 'on' : ''} ${menu?.key === r.key ? 'ctx' : ''} ${drop?.key === r.key ? (drop.below ? 'drop-below' : 'drop-above') : ''}`}
            onClick={() => openFavorite(r.key)}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMenu({ x: e.clientX, y: e.clientY, key: r.key });
            }}
            onDragStart={(e) => {
              e.dataTransfer.setData('text/yoji-favorite', r.key);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes('text/yoji-favorite')) return;
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect(), below = e.clientY > rect.top + rect.height / 2;
              if (drop?.key !== r.key || drop.below !== below) setDrop({ key: r.key, below });
            }}
            onDragLeave={() => setDrop(null)}
            onDrop={(e) => {
              e.preventDefault();
              const below = drop?.key === r.key && drop.below;
              setDrop(null);
              const key = e.dataTransfer.getData('text/yoji-favorite');
              if (key && key !== r.key) moveFavorite(key, below ? (rows[i + 1]?.key ?? null) : r.key);
            }}
          >
            <span className="ni-ic">{face(r, 16)}</span>
            <span className="nm">{r.title}</span>
            <span className="fav-st">{status(r)}</span>
          </button>
        ))}
      </nav>
      {menu ? (
        <Menu
          x={menu.x}
          y={menu.y}
          sections={[[
            { label: t('shell.fav.open'), icon: I.enter, keys: [], run: () => openFavorite(menu.key) },
            { label: t('shell.fav.remove'), icon: favoriteIcon, keys: [], run: () => removeFavorite(menu.key) },
          ]]}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </>
  );
}
