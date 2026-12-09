// Convex's client reconnects on a backoff that grows to 16 s, give or take half (once, an offline card
// approval went 20.3 s after the network came back). It cuts that wait short only on the window's `online` event, which
// never fires when the server path comes back while Wi-Fi stayed up, and never fires at all on the phone, where React Native
// has no such event. So while something waits in an outbox for the connection, the backoff is held at
// QUICK_RECONNECT_MS and the send goes within about a second of the connection being back. That is a socket attempt
// every 0.5 to 1.5 s while offline with a send waiting, and no Convex function runs until a socket is up.
import type { ConvexReactClient } from 'convex/react';

/** The longest the client waits between reconnect attempts while a send waits (jittered by half either way). */
export const QUICK_RECONNECT_MS = 1000;

/** The parts of Convex's WebSocketManager this uses; reconnect.test.ts checks them against the installed convex. */
interface SocketManager { maxBackoff: number; tryReconnectImmediately(): void }

function manager(client: ConvexReactClient): SocketManager | null {
  try {
    const m = (client as unknown as { sync?: { webSocketManager?: SocketManager } }).sync?.webSocketManager;
    return m && typeof m.maxBackoff === 'number' && typeof m.tryReconnectImmediately === 'function' ? m : null;
  } catch {
    return null;
  }
}

const holds = new WeakMap<SocketManager, { n: number; max: number }>();

/**
 * Holds the client's reconnect backoff at QUICK_RECONNECT_MS and tries once at once, until every caller releases it.
 * Call while something waits for the connection; the release puts Convex's own backoff back.
 */
export function holdQuickReconnect(client: ConvexReactClient): () => void {
  const m = manager(client);
  if (!m) return () => undefined;
  const hold = holds.get(m) ?? { n: 0, max: m.maxBackoff };
  hold.n += 1;
  holds.set(m, hold);
  m.maxBackoff = QUICK_RECONNECT_MS;
  m.tryReconnectImmediately();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    hold.n -= 1;
    if (hold.n) return;
    m.maxBackoff = hold.max;
    holds.delete(m);
  };
}

/** Reconnects now if the client is waiting out a backoff (the app coming to the foreground); does nothing while connected. */
export function reconnectNow(client: ConvexReactClient): void {
  manager(client)?.tryReconnectImmediately();
}
