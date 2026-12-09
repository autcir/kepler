// The task page's agent chats: one strip per chat linked to the task, whatever needs you first, opening it in Agents.
import type { ReactElement } from 'react';
import { openAgents } from './actions';
import { agentFor, AgentAvatar, useKnownChats, useNow } from './agentsUi';
import { relativeTime } from './integrationsData';
import { useT } from '../../shared/i18n/react';

export function ChatStrip({ taskId }: { taskId: string }): ReactElement | null {
  const t = useT();
  const now = useNow();
  const linked = useKnownChats().filter((c) => c.taskId === taskId);
  if (!linked.length) return null;
  return (
    <div className="ag-strip" aria-label={t('agents.chat.agentChats')}>
      {linked.map((c) => (
        <button key={c.key} type="button" className="ag-strip-row" onClick={() => openAgents(c.key)}>
          <AgentAvatar agent={agentFor(c.agent)} size={20} chat={c} />
          <b>{c.title}</b>
          <span className="ag-strip-line">{c.line}</span>
          <time>{relativeTime(c.at, now)}</time>
        </button>
      ))}
    </div>
  );
}
