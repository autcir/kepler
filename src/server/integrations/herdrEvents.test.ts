import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { HerdrEventStream, type HerdrPaneEvent, buildSubscribeRequest, parseHerdrEventLine } from './herdrEvents';

describe('parseHerdrEventLine', () => {
  it('reads closed, exited and status events, with dotted or underscored names', () => {
    expect(parseHerdrEventLine('{"event":"pane_closed","data":{"pane_id":"w1:p2","workspace_id":"w1"}}')).toEqual({ kind: 'closed', paneId: 'w1:p2' });
    expect(parseHerdrEventLine('{"event":"pane.exited","data":{"pane_id":"w1:p2"}}')).toEqual({ kind: 'exited', paneId: 'w1:p2' });
    expect(
      parseHerdrEventLine('{"event":"pane.agent_status_changed","data":{"pane_id":"w1:p2","workspace_id":"w1","agent_status":"done"}}'),
    ).toEqual({ kind: 'status', paneId: 'w1:p2', agentStatus: 'done' });
  });

  it('ignores the ack, other events, unsafe pane ids and malformed lines', () => {
    expect(parseHerdrEventLine('{"id":"x","result":{"type":"subscription_started"}}')).toBeNull();
    expect(parseHerdrEventLine('{"event":"tab_created","data":{"pane_id":"w1:p2"}}')).toBeNull();
    expect(parseHerdrEventLine('{"event":"pane_closed","data":{"pane_id":"w1;rm -rf"}}')).toBeNull();
    expect(parseHerdrEventLine('not json')).toBeNull();
    expect(parseHerdrEventLine('')).toBeNull();
  });

  it('subscribes only to the three pane events', () => {
    const req = JSON.parse(buildSubscribeRequest('i1'));
    expect(req.method).toBe('events.subscribe');
    expect(req.params.subscriptions.map((s: { type: string }) => s.type)).toEqual(['pane.closed', 'pane.exited', 'pane.agent_status_changed']);
  });
});

describe('HerdrEventStream over a real Unix socket', () => {
  let dir: string;
  let server: Server | undefined;
  let stream: HerdrEventStream | undefined;

  afterEach(async () => {
    stream?.stop();
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    if (dir) rmSync(dir, { recursive: true, force: true });
    server = undefined;
    stream = undefined;
  });

  async function until(check: () => boolean, ms = 3000): Promise<void> {
    const end = Date.now() + ms;
    while (!check()) {
      if (Date.now() > end) throw new Error('timed out');
      await new Promise((r) => setTimeout(r, 10));
    }
  }

  it('sends the subscription and delivers pushed events, even split across chunks', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kepler-herdr-'));
    const path = join(dir, 'h.sock');
    const received: string[] = [];
    let client: Socket | undefined;
    server = createServer((c) => {
      client = c;
      c.on('data', (d) => received.push(d.toString()));
    });
    await new Promise<void>((resolve) => server!.listen(path, resolve));

    const events: HerdrPaneEvent[] = [];
    stream = new HerdrEventStream({ socketPath: path, onEvent: (e) => events.push(e), retryMs: 20 });
    stream.start();
    await until(() => received.length > 0);
    expect(received.join('')).toContain('events.subscribe');

    const line = '{"event":"pane_closed","data":{"pane_id":"w3:p1"}}\n';
    client!.write(line.slice(0, 15));
    await new Promise((r) => setTimeout(r, 20));
    client!.write(line.slice(15));
    await until(() => events.length === 1);
    expect(events[0]).toEqual({ kind: 'closed', paneId: 'w3:p1' });
  });

  it('connects later when the socket appears, and reconnects after the server drops it', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kepler-herdr-'));
    const path = join(dir, 'late.sock');
    const events: HerdrPaneEvent[] = [];
    stream = new HerdrEventStream({ socketPath: path, onEvent: (e) => events.push(e), retryMs: 20, maxRetryMs: 40 });
    stream.start();
    await new Promise((r) => setTimeout(r, 60));
    expect(stream.connected).toBe(false);

    let first: Socket | undefined;
    let connections = 0;
    server = createServer((c) => {
      connections += 1;
      first ??= c;
      c.on('data', () => c.write('{"event":"pane_exited","data":{"pane_id":"w3:p9"}}\n'));
    });
    await new Promise<void>((resolve) => server!.listen(path, resolve));
    await until(() => events.length === 1);
    first!.destroy();
    await until(() => connections === 2 && events.length === 2);
    expect(events.map((e) => e.kind)).toEqual(['exited', 'exited']);
  });
});
