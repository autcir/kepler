import { EventEmitter } from 'node:events';
import type { Response } from 'express';

export type KeplerRealtimeEventType =
  | 'connected'
  | 'workspace:updated'
  | 'herdr:updated'
  | 'herdr:pty'
  | 'brain:updated'
  | 'task:updated'
  | 'approval:updated'
  | 'agent:updated';

export interface KeplerRealtimeEvent {
  id: string;
  type: KeplerRealtimeEventType;
  timestamp: string;
  scope?: string;
  detail?: Record<string, unknown>;
}

interface SseClient {
  id: string;
  userId: string;
  res: Response;
}

class KeplerRealtimeBus {
  private readonly emitter = new EventEmitter();
  private readonly clients = new Map<string, SseClient>();
  private seq = 0;

  constructor() {
    this.emitter.setMaxListeners(200);
  }

  publish(type: KeplerRealtimeEventType, scope?: string, detail?: Record<string, unknown>): KeplerRealtimeEvent {
    const event: KeplerRealtimeEvent = {
      id: `evt-${Date.now()}-${++this.seq}`,
      type,
      timestamp: new Date().toISOString(),
      scope,
      detail,
    };
    this.emitter.emit('event', event);
    const payload = `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const [clientId, client] of this.clients.entries()) {
      try {
        client.res.write(payload);
      } catch {
        this.clients.delete(clientId);
      }
    }
    return event;
  }

  subscribe(userId: string, res: Response): () => void {
    const clientId = `sse-${Date.now()}-${++this.seq}`;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    this.clients.set(clientId, { id: clientId, userId, res });

    const welcome: KeplerRealtimeEvent = {
      id: `evt-${Date.now()}-${++this.seq}`,
      type: 'connected',
      timestamp: new Date().toISOString(),
      detail: { connectedClients: this.clients.size },
    };
    res.write(`id: ${welcome.id}\nevent: connected\ndata: ${JSON.stringify(welcome)}\n\n`);

    const heartbeat = setInterval(() => {
      try {
        res.write(`: heartbeat ${Date.now()}\n\n`);
      } catch {
        cleanup();
      }
    }, 25_000);

    const cleanup = () => {
      clearInterval(heartbeat);
      this.clients.delete(clientId);
    };

    res.on('close', cleanup);
    return cleanup;
  }

  getConnectedCount(): number {
    return this.clients.size;
  }
}

export const realtimeBus = new KeplerRealtimeBus();
