// Whether a composer shows the waiting line just above it. The line means the other side hasn't answered
// yet: a turn is in flight, or a send hasn't landed. It goes away the moment the reply arrives, and it never
// locks the composer (a send-lock, where one exists, stays where it is).

/** yoji Agent: a turn is in flight, or the message you just sent isn't in the chat yet. */
export const agentWaiting = (answering: boolean, sending: boolean): boolean => answering || sending;

/** A Capy Captain: it's working, or a message you sent isn't in its transcript yet. */
export const captainWaiting = (status: string | undefined, pending: number): boolean => status === 'working' || pending > 0;

/** An agent chat: a turn is working, or your message is still on its way. Stale and unpicked are not waiting. */
export const canvasWaiting = (tail: { kind: string } | null, sending: boolean): boolean =>
  sending || tail?.kind === 'working' || tail?.kind === 'sending';
