// shared/reconnect reaches into Convex's WebSocketManager, so this checks it against the installed convex:
// if an upgrade renames what it uses, this fails instead of sends quietly waiting out the full backoff again.
import { ConvexReactClient } from 'convex/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdQuickReconnect, QUICK_RECONNECT_MS, reconnectNow } from './reconnect';

/** A socket that never connects, like a network that's down. */
class DeadSocket {
  static opened = 0;
  readyState = 0;
  onopen: (() => void) | null = null;
  onclose: ((e: { code: number; reason: string }) => void) | null = null;
  onerror: ((e: { message?: string }) => void) | null = null;
  onmessage: (() => void) | null = null;
  constructor() {
    DeadSocket.opened += 1;
    setTimeout(() => {
      this.readyState = 3;
      this.onerror?.({});
      this.onclose?.({ code: 1006, reason: '' });
    }, 0);
  }
  send(): void {}
  close(): void {}
}

const clients: ConvexReactClient[] = [];
const clientOf = () => {
  const c = new ConvexReactClient('https://quick-reconnect-test.convex.cloud', { webSocketConstructor: DeadSocket as unknown as typeof WebSocket, unsavedChangesWarning: false });
  clients.push(c);
  return c;
};
const managerOf = (c: ConvexReactClient) => (c as unknown as { sync: { webSocketManager: { maxBackoff: number; scheduledReconnect: { backoffMs: number } | null } } }).sync.webSocketManager;

afterEach(() => {
  for (const c of clients.splice(0)) void c.close();
  vi.useRealTimers();
});

describe('quick reconnect while a send waits', () => {
  it('finds the backoff it holds in the installed convex, holds it while anyone waits, and puts it back after', () => {
    const c = clientOf(), m = managerOf(c);
    const usual = m.maxBackoff;
    expect(usual).toBeGreaterThan(QUICK_RECONNECT_MS);
    const a = holdQuickReconnect(c), b = holdQuickReconnect(c);
    expect(m.maxBackoff).toBe(QUICK_RECONNECT_MS);
    a();
    a();
    expect(m.maxBackoff).toBe(QUICK_RECONNECT_MS);
    b();
    expect(m.maxBackoff).toBe(usual);
  });

  it('keeps each wait between attempts within 1.5 s while held, where Convex alone grows it toward 24 s', async () => {
    vi.useFakeTimers();
    const c = clientOf(), m = managerOf(c);
    const waits = async (step: number) => {
      const seen: number[] = [];
      for (let i = 0; i < 8; i++) {
        await vi.advanceTimersByTimeAsync(step);
        if (m.scheduledReconnect) seen.push(m.scheduledReconnect.backoffMs);
      }
      return seen;
    };
    expect(Math.max(...(await waits(30_000)))).toBeGreaterThan(QUICK_RECONNECT_MS * 1.5);
    const opened = DeadSocket.opened;
    const release = holdQuickReconnect(c);
    expect(DeadSocket.opened).toBe(opened + 1);
    const before = DeadSocket.opened;
    expect(Math.max(...(await waits(3_000)))).toBeLessThanOrEqual(QUICK_RECONNECT_MS * 1.5);
    expect(DeadSocket.opened - before).toBeGreaterThanOrEqual(16);
    release();
    reconnectNow(c);
  });
});
