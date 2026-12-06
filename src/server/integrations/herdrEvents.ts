import { existsSync } from 'node:fs';
import { createConnection, type Socket } from 'node:net';
import { resolveHerdrSocketPath } from './herdr';

/**
 * Herdr pushes pane events over its Unix socket (`events.subscribe`, protocol 22), so a closed pane is seen at once
 * instead of at the next poll of the CLI. This is a read-only subscription: it never writes to a pane.
 */
export type HerdrPaneEventKind = 'closed' | 'exited' | 'status';

export interface HerdrPaneEvent {
  kind: HerdrPaneEventKind;
  paneId: string;
  /** Native agent status for a `status` event: idle, working, blocked, done or unknown. */
  agentStatus?: string;
}

const SUBSCRIPTIONS = [{ type: 'pane.closed' }, { type: 'pane.exited' }, { type: 'pane.agent_status_changed' }];
const PANE_ID = /^[A-Za-z0-9:_-]{1,64}$/;

export function buildSubscribeRequest(id: string): string {
  return `${JSON.stringify({ id, method: 'events.subscribe', params: { subscriptions: SUBSCRIPTIONS } })}\n`;
}

/** Parses one line of the stream. Returns null for the subscription ack, other events and anything malformed. */
export function parseHerdrEventLine(line: string): HerdrPaneEvent | null {
  let msg: unknown;
  try {
    msg = JSON.parse(line);
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object') return null;
  const envelope = msg as { event?: unknown; data?: unknown; result?: { event?: unknown; data?: unknown } };
  const eventName = envelope.event ?? envelope.result?.event;
  const data = (envelope.data ?? envelope.result?.data) as { pane_id?: unknown; pane?: { pane_id?: unknown }; agent_status?: unknown } | undefined;
  if (typeof eventName !== 'string' || !data || typeof data !== 'object') return null;
  const paneId = typeof data.pane_id === 'string' ? data.pane_id : typeof data.pane?.pane_id === 'string' ? data.pane.pane_id : undefined;
  if (!paneId || !PANE_ID.test(paneId)) return null;
  switch (eventName.replace(/\./g, '_')) {
    case 'pane_closed':
      return { kind: 'closed', paneId };
    case 'pane_exited':
      return { kind: 'exited', paneId };
    case 'pane_agent_status_changed':
      return { kind: 'status', paneId, agentStatus: typeof data.agent_status === 'string' ? data.agent_status : undefined };
    default:
      return null;
  }
}

export interface HerdrEventStreamOptions {
  onEvent: (event: HerdrPaneEvent) => void;
  socketPath?: string;
  /** First and largest wait before reconnecting, in milliseconds. */
  retryMs?: number;
  maxRetryMs?: number;
}

/** Keeps one subscription open and reconnects with a growing wait. With no socket on the host it just keeps checking. */
export class HerdrEventStream {
  private socket: Socket | null = null;
  private timer: NodeJS.Timeout | null = null;
  private stopped = true;
  private wait: number;
  connected = false;

  constructor(private readonly opts: HerdrEventStreamOptions) {
    this.wait = opts.retryMs ?? 1000;
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.connected = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.socket?.destroy();
    this.socket = null;
  }

  private retry(): void {
    this.connected = false;
    if (this.stopped || this.timer) return;
    const delay = this.wait;
    this.wait = Math.min(this.wait * 2, this.opts.maxRetryMs ?? 30_000);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.connect();
    }, delay);
    this.timer.unref?.();
  }

  private connect(): void {
    if (this.stopped) return;
    const path = this.opts.socketPath ?? resolveHerdrSocketPath();
    if (!path || !existsSync(path)) {
      this.retry();
      return;
    }
    let buffer = '';
    const sock = createConnection(path);
    this.socket = sock;
    sock.on('connect', () => {
      this.wait = this.opts.retryMs ?? 1000;
      this.connected = true;
      sock.write(buildSubscribeRequest(`kepler-events-${Date.now()}`));
    });
    sock.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      if (buffer.length > 1_000_000) buffer = '';
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        const event = parseHerdrEventLine(buffer.slice(0, nl).trim());
        buffer = buffer.slice(nl + 1);
        if (event) {
          try {
            this.opts.onEvent(event);
          } catch {
            // a handler error must not drop the subscription
          }
        }
        nl = buffer.indexOf('\n');
      }
    });
    const lost = () => {
      if (this.socket === sock) this.socket = null;
      this.retry();
    };
    sock.on('error', () => sock.destroy());
    sock.on('close', lost);
  }
}
