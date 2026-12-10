import { randomUUID } from 'node:crypto';
import type { Response } from 'express';

export interface RealtimeEventPayload {
  id: string;
  type: string;
  timestamp: string;
  scope?: string;
  data?: unknown;
}

interface Subscriber {
  id: string;
  userId: string;
  res: Response;
  heartbeat: NodeJS.Timeout;
}

class RealtimeBus {
  private readonly subscribers = new Set<Subscriber>();

  subscribe(userId: string, res: Response): () => void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const subId = randomUUID();
    const writeFrame = (evt: RealtimeEventPayload) => {
      if (res.writableEnded) return;
      try {
        res.write(`event: ${evt.type}\ndata: ${JSON.stringify(evt)}\n\n`);
      } catch {
        cleanup();
      }
    };

    const heartbeat = setInterval(() => {
      if (res.writableEnded) {
        cleanup();
        return;
      }
      try {
        res.write(`: heartbeat ${Date.now()}\n\n`);
      } catch {
        cleanup();
      }
    }, 20_000);
    heartbeat.unref?.();

    const sub: Subscriber = { id: subId, userId, res, heartbeat };
    this.subscribers.add(sub);

    const cleanup = () => {
      clearInterval(heartbeat);
      this.subscribers.delete(sub);
    };

    res.on('close', cleanup);
    res.on('error', cleanup);

    writeFrame({
      id: `rt-${randomUUID().slice(0, 8)}`,
      type: 'connected',
      timestamp: new Date().toISOString(),
      scope: userId,
    });

    return cleanup;
  }

  publish(type: string, scope?: string, data?: unknown): void {
    const evt: RealtimeEventPayload = {
      id: `rt-${randomUUID().slice(0, 8)}`,
      type,
      timestamp: new Date().toISOString(),
      scope,
      data,
    };
    const frame = `event: ${type}\ndata: ${JSON.stringify(evt)}\n\n`;
    for (const sub of [...this.subscribers]) {
      if (sub.res.writableEnded) {
        clearInterval(sub.heartbeat);
        this.subscribers.delete(sub);
        continue;
      }
      try {
        sub.res.write(frame);
      } catch {
        clearInterval(sub.heartbeat);
        this.subscribers.delete(sub);
      }
    }
  }

  getConnectedCount(): number {
    return this.subscribers.size;
  }
}

export const realtimeBus = new RealtimeBus();
