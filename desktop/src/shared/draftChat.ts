// A new chat before its first message (the Mac agents panel's New chat and Chats +, and the phone Agents header's +):
// only the pane's own state until you send, so leaving it leaves nothing anywhere. The first send starts the chat on the
// agent you picked, and its row then comes from the list the sidebar already reads: capyChats:list for Capy and
// agents:list for the agent.
import type { AgentConnection } from './agentAdapter';
import { capyChatKey } from './agentsPanel';
import type { ModelChoice } from './capyModels';
import type { StartArgs, StartResult } from './newChat';

/** Where the agent you last started a chat with is kept, so the next draft starts on it. */
export const LAST_AGENT_KEY = 'yoji.newChatAgent';

/** The agents a draft can start a chat with, in Settings' order: Capy, then the agent when it can start chats. */
export function draftAgents(conns: readonly AgentConnection[]): AgentConnection[] {
  return conns.filter((c) => c.kind === 'capy' || c.capabilities.start);
}

/** A new chat's title: the first line you wrote, cut to a list row's length. */
export function chatTitle(text: string): string {
  const line = text.split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).find(Boolean) ?? 'New chat';
  return line.length > 60 ? line.slice(0, 59).trimEnd() + '…' : line;
}

/** The agent a draft is on: the one you picked in it, else the one you last started a chat with, else the first. */
export function draftAgent(agents: readonly AgentConnection[], picked: string | null, last: string | null): AgentConnection | null {
  return agents.find((a) => a.id === picked) ?? agents.find((a) => a.id === last) ?? agents[0] ?? null;
}

/** What a first send needs from the backend (IntegrationsSource has all of it). */
export interface DraftWire {
  startCapyChat?(text: string, requestId: string, model?: ModelChoice): Promise<{ id: string }>;
  startChat(args: StartArgs): Promise<StartResult>;
}

/** A first send the agent refused, in words the pane shows; `retry` means the next try needs a new request id. */
export class DraftRefused extends Error {
  constructor(message: string, readonly retry = false) {
    super(message);
  }
}

/**
 * Sends a draft's first message to `agent`, which starts the chat, and answers the row key it lists under. The request
 * id comes from the draft, so a second tap or a retry reaches the agent as the same start.
 */
export async function sendDraft(wire: DraftWire, agent: AgentConnection, text: string, ids: { requestId: string }, model?: ModelChoice): Promise<string> {
  const body = text.trim();
  if (!body) throw new DraftRefused('Write something first');
  if (agent.kind === 'capy') {
    if (!wire.startCapyChat) throw new DraftRefused('This yoji can’t start Capy chats');
    return capyChatKey(await wire.startCapyChat(body, ids.requestId, model));
  }
  const r = await wire.startChat({ requestId: ids.requestId, brief: body, title: chatTitle(body) });
  if (!r.ok) throw new DraftRefused(r.failure.message, !!r.failure.rotate);
  return r.key;
}
