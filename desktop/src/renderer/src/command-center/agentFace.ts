// One face per agent, the same on every screen: the body and the blink timing come from the id, so a
// roster card and the registry row show the same creature. States follow the agent's own status.
import { botAvatarTypes, type BotAvatarState, type BotAvatarType } from 'bot-avatars';

/** FNV-1a, 32 bit: small, stable, and the same in every runtime. */
export function faceHash(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function agentFaceType(id: string): BotAvatarType {
  return botAvatarTypes[faceHash(id) % botAvatarTypes.length]!;
}

/** 0–1, so a row of agents does not blink and glance in unison. */
export function agentFaceSeed(id: string): number {
  return (faceHash(id) % 997) / 997;
}

/** The bot's animation: hopping while it runs, asleep when it is not reachable. */
export function agentFaceState(status?: string | null): BotAvatarState {
  if (status === 'running' || status === 'awaiting_approval' || status === 'busy') return 'working';
  if (status === 'offline' || status === 'error') return 'sleeping';
  return 'default';
}
