// yoji Agent's mark on Mac (geometry in shared/agentMark.ts). `live` shows the working indicator while the agent works:
// v04's bloom on its grey ghost, or with THINKING_LOADER = 'matrix', the petals glowing round the flower as before.
import type { ReactElement } from 'react';
import { MARK_LOOP, MARK_PETALS } from '../../shared/agentMark';
import { THINKING_LOADER } from '../../shared/petalLoader';
import { PetalLoader } from './PetalLoader';
import type { ChatMark } from './agentTabs';
import { spinner } from './voice';
import { useT } from '../../shared/i18n/react';

export function AgentMark({ size = 16, live = false }: { size?: number; live?: boolean }): ReactElement {
  if (live && THINKING_LOADER === 'petal') return <PetalLoader size={size} live className="ya-mk" />;
  return (
    <svg className={`ya-mk ${live ? 'live' : ''}`} width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      {MARK_PETALS.map((p) => <path key={p.i} className="c" d={p.d} style={live ? { animationDelay: `-${p.phase * MARK_LOOP}s` } : undefined} />)}
    </svg>
  );
}

/** A chat's mark in its tab, History row, pill and chip: a spinner while yoji works in it, a blue dot for a reply you haven't seen. */
export function Mark({ mark }: { mark: ChatMark }): ReactElement | null {
  const t = useT();
  if (mark === 'working') return <span className="ya-mark" role="img" aria-label={t('agents.chat.working')} title={t('agents.chat.working')}>{spinner}</span>;
  if (mark === 'unread') return <span className="ya-mark" role="img" aria-label={t('agents.chat.newReply')} title={t('agents.chat.newReply')}><span className="ya-dot" /></span>;
  return null;
}
