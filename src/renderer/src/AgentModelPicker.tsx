// The models a chat's picker lists (AgentsBeta ChatPicker): every model the connected providers offer
// (src/shared/agentModels.ts), named and grouped from Capy's catalog like the composer's picker, with the default new
// chats start on, kept on the deployment (convex/models.ts agentModel).
import { useEffect, useState } from 'react';
import { agentModelOptions, useAgentModel, useModelStatus, type AgentConn } from '../../shared/agentClient';
import { agentModelList, agentModelNote, type AgentModelOption } from '../../shared/agentModels';
import { errorText, useAgentConn } from './data';
import { useCapyModels } from './integrationsData';

/** Each provider's list, kept for five minutes per set of connected providers, so opening the panel doesn't ask again. */
let cache: { conn: AgentConn; sig: string; at: number; options: AgentModelOption[] } | null = null;
const FRESH = 5 * 60_000;

/** The pick, its list in the picker's shape, and why it isn't in effect; null until the backend answers. */
export function useAgentModels() {
  const conn = useAgentConn(), status = useModelStatus(conn), state = useAgentModel(conn), catalog = useCapyModels().list;
  const sig = status ? [status.house?.id, ...status.providers.map((p) => `${p._id}:${p.model}`)].join(',') : '';
  const [options, setOptions] = useState<AgentModelOption[] | null>(() => (cache && cache.conn === conn && cache.sig === sig ? cache.options : null));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!conn || !status) return;
    if (cache && cache.conn === conn && cache.sig === sig && Date.now() - cache.at < FRESH) return void setOptions(cache.options);
    let live = true;
    setLoading(true);
    agentModelOptions(conn).then(
      (o) => live && ((cache = { conn, sig, at: Date.now(), options: o }), setOptions(o), setError(null)),
      (e: unknown) => live && setError(errorText(e)),
    ).finally(() => live && setLoading(false));
    return () => void (live = false);
  }, [conn, sig, tries]);
  const built = status && state !== undefined ? agentModelList(status, options, state, catalog) : null;
  return { conn, status, state, built, note: agentModelNote(status, state), error, loading, retry: () => ((cache = null), setTries((n) => n + 1)) };
}
