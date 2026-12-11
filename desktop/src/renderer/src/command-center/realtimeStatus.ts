/* The state of the live event stream as the client reports it: not just connected or not. */

export type RealtimePhase = 'idle' | 'connecting' | 'open' | 'backoff' | 'closed';

export interface RealtimeStatus {
  connected: boolean;
  phase: RealtimePhase;
  /** Failed attempts since the stream was last open; 0 while it is open. */
  attempt: number;
  lastError?: string;
}

export type RealtimeEvent =
  | { type: 'connect' }
  | { type: 'open' }
  | { type: 'error'; message?: string }
  | { type: 'retry' }
  | { type: 'close' };

export const INITIAL_REALTIME_STATUS: RealtimeStatus = {
  connected: false,
  phase: 'idle',
  attempt: 0,
};

const MAX_ERROR_LENGTH = 200;
const UNKNOWN_ERROR = 'The connection was lost without an error message.';

function cleanError(message: string | undefined): string {
  const text = (message ?? '').replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, MAX_ERROR_LENGTH) : UNKNOWN_ERROR;
}

/** A pure transition: the same state and event always give the same next state. */
export function reduceRealtime(state: RealtimeStatus, event: RealtimeEvent): RealtimeStatus {
  switch (event.type) {
    case 'connect':
    case 'retry':
      return { ...state, connected: false, phase: 'connecting' };
    case 'open':
      return { connected: true, phase: 'open', attempt: 0 };
    case 'error':
      return {
        connected: false,
        phase: 'backoff',
        attempt: state.attempt + 1,
        lastError: cleanError(event.message),
      };
    case 'close':
      return { ...state, connected: false, phase: 'closed' };
  }
}

export interface RealtimeDetailLike {
  phase?: string;
  attempt?: number;
  lastError?: string;
}

/** The detail a diagnosis needs; nothing to explain while the stream is open. */
export function realtimeDetail(status: RealtimeStatus): RealtimeDetailLike | null {
  if (status.connected) return null;
  return {
    phase: status.phase,
    attempt: status.attempt,
    ...(status.lastError ? { lastError: status.lastError } : {}),
  };
}
