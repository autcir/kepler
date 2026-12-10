import { randomUUID } from 'node:crypto';
import type { Response } from 'express';

export interface RealtimeBusEvent {
  id: string;
  type: string;
  scope: string;
  timestamp: string;
  payload?: unknown;
}

interface Subscriber {
  id: string;
  userId: string;
  res: Response;
  heartbeatTimer: NodeJS.Timeout;
}

class RealtimeEventBus {
  private readonly subscribers = new Map<string, Subscriber>();

  subscribe(userId: string, res: Response): string {
    const id = `sse-${randomUUID().slice(0, 8)}`;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const hello: RealtimeBusEvent = {
      id,
      type: 'system:connected',
      scope: 'global',
      timestamp: new Date().toISOString(),
      payload: { subscriberId: id },
    };
    try {
      res.write(`event: ${hello.type}\ndata: ${JSON.stringify(hello)}\n\n`);
    } catch {
      return id;
    }

    const heartbeatTimer = setInterval(() => {
      try {
        res.write(`: keepalive ${Date.now()}\n\n`);
      } catch {
        this.unsubscribe(id);
      }
    }, 15_000);
    heartbeatTimer.unref?.();

    const sub: Subscriber = { id, userId, res, heartbeatTimer };
    this.subscribers.set(id, sub);

    res.on('close', () => {
      this.unsubscribe(id);
    });
    res.on('error', () => {
      this.unsubscribe(id);
    });

    return id;
  }

  unsubscribe(id: string): void {
    const sub = this.subscribers.get(id);
    if (!sub) return;
    clearInterval(sub.heartbeatTimer);
    this.subscribers.delete(id);
  }

  getConnectedCount(): number {
    return this.subscribers.size;
  }

  publish(type: string, scope = 'global', payload?: unknown): void {
    if (this.subscribers.size === 0) return;
    const event: RealtimeBusEvent = {
      id: `evt-${randomUUID().slice(0, 8)}`,
      type,
      scope,
      timestamp: new Date().toISOString(),
      payload,
    };
    const frame = `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const [id, sub] of this.subscribers.entries()) {
      try {
        sub.res.write(frame);
      } catch {
        this.unsubscribe(id);
      }
    }
  }
}

export const realtimeBus = new RealtimeEventBus();
