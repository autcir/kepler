// The Mac side of Agents: each agent's avatar, the grid that moves while it works, the state badge a
// chat's avatar wears, and the chats themselves (kept for the command menu and the sidebar).
import { useEffect, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import { AGENTS, agentsBadgeCount, CLEAR_AFTER, type Agent, type AgentId, type Chat } from '../../shared/agents';
import canvasAvatar from './assets/agent-glyph.svg';
import { useAgentsFrom, useIntegrationsSource } from './integrationsData';
import { PetalLoader } from './PetalLoader';
import { THINKING_LOADER } from '../../shared/petalLoader';
import { useUI } from './store';
import { CANVAS } from '../../shared/canvasAgent';
import { useT } from '../../shared/i18n/react';

const AVATARS: Record<AgentId, string> = { [CANVAS]: canvasAvatar };
export const agentFor = (id: AgentId): Agent<string> => ({ ...AGENTS[id], avatar: AVATARS[id] });

/** Re-renders every `ms`, for relative times and Working's elapsed time. */
export function useNow(ms = 30_000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

let latest: Chat[] = [];
let latestArchived: Chat[] = [];
let known: Chat[] = [];
const listeners = new Set<() => void>();
/** The chats the sidebar (always on screen) last saw, for the command menu. */
export const getChats = (): Chat[] => latest;
/** What's behind Agents' Archived row, so the command menu still finds those chats. */
export const getArchivedChats = (): Chat[] => latestArchived;
const getKnown = (): Chat[] => known;
/** Every chat, Archived ones included, for the task page's linked chats. */
export const useKnownChats = (): Chat[] => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), getKnown, getKnown);

/** A counter's text: nothing at zero, 99+ past 99. */
export const countLabel = (n: number): string => (n > 99 ? '99+' : n > 0 ? String(n) : '');

export function useAgents(now: number): ReturnType<typeof useAgentsFrom> & { needsYou: number } {
  const agents = useAgentsFrom(useIntegrationsSource(), now, CLEAR_AFTER[useUI().clearChats]);
  useEffect(() => {
    latest = agents.chats;
    latestArchived = agents.archived;
    known = [...agents.chats, ...agents.archived];
    listeners.forEach((l) => l());
  }, [agents.chats, agents.archived]);
  return { ...agents, needsYou: agentsBadgeCount(agents.chats) };
}

/**
 * The 3×3 grid from ADR 0512. While the agent works it's a quiet grey grid whose cells light up in the
 * accent one after another, so it reads at a glance without flashing; it stops when a run goes stale.
 */
/** Each cell's phase in the 2.4s loop, scattered so about three cells glow at once, never in a wave. */
const MATRIX = [0, 0.5, 0.25, 0.75, 0.1, 0.6, 0.35, 0.85, 0.2];
const LOOP_S = 2.4;
const CELLS = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => ({ i: r * 3 + c, x: 1.75 + c * 4.5, y: 1.75 + r * 4.5 })));

export function GridIcon({ size = 16, live = false }: { size?: number; live?: boolean }): ReactElement {
  return (
    <svg className={`ag-grid ${live ? 'live' : ''}`} width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      {CELLS.map(({ i, x, y }) => <rect key={i} className="base" x={x} y={y} width="3.5" height="3.5" rx="1" fill="currentColor" />)}
      {live ? CELLS.map(({ i, x, y }) => <rect key={`l${i}`} className="lit" x={x} y={y} width="3.5" height="3.5" rx="1" style={{ animationDelay: `-${MATRIX[i]! * LOOP_S}s` }} />) : null}
    </svg>
  );
}

/**
 * The working indicator wherever an agent works or stopped: v04's petals, or the grid above with THINKING_LOADER =
 * 'matrix'. The grid stays the Agents icon in navigation either way.
 */
export function ThinkingIcon({ size = 16, live = false }: { size?: number; live?: boolean }): ReactElement {
  return THINKING_LOADER === 'petal' ? <PetalLoader size={size} live={live} /> : <GridIcon size={size} live={live} />;
}

/** The one icon a chat's state gets: the grid while it works, ? or ! when it needs you, a dot for a result you haven't opened. */
export function ChatBadge({ chat }: { chat: Pick<Chat, 'state' | 'need' | 'unread'> }): ReactElement | null {
  const t = useT();
  if (chat.state === 'needs') return <span className="ag-badge need" aria-label={t(chat.need === 'question' ? 'agents.chat.hasQuestion' : 'agents.chat.failed')}>{chat.need === 'question' ? '?' : '!'}</span>;
  if (chat.state === 'working' || chat.state === 'sending' || chat.state === 'stale') return <span className={`ag-badge grid ${chat.state}`} aria-label={t(chat.state === 'stale' ? 'agents.chat.noUpdate' : 'agents.chat.working')}><ThinkingIcon size={12} live={chat.state !== 'stale'} /></span>;
  if (chat.unread) return <span className="ag-badge dot" aria-label={t('agents.chat.unread')} />;
  return null;
}

/**
 * The head of the one agent-chat pane, whatever agent the chat is with: its face, its title, which connection it's on
 * (`via`, shown only when more than one agent is connected) and the pane's own actions.
 */
export function AgentPaneHead({ face, title, via, children }: { face: ReactNode; title: string; via?: string; children?: ReactNode }): ReactElement {
  return (
    <div className="ibx-ph ag-ph">
      {face}
      <b className="ag-ph-title">{title}</b>
      {via ? <span className="ag-via">{via}</span> : null}
      {children}
    </div>
  );
}

/** The agent's avatar, with the chat's state as a corner badge when given. */
export function AgentAvatar({ agent, size = 28, chat }: { agent: Agent<string>; size?: number; chat?: Pick<Chat, 'state' | 'need' | 'unread'> }): ReactElement {
  return (
    <span className="ag-av" style={{ width: size, height: size }} title={agent.name}>
      <img src={agent.avatar} width={size} height={size} alt="" draggable={false} />
      {chat ? <ChatBadge chat={chat} /> : null}
    </span>
  );
}
