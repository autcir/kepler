// Regression tests for the durable-send fixes.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CaptainMessage, CaptainView, PendingCaptainSend } from './captains';
import { CANVAS, CANVAS_NAME } from './canvasAgent';

vi.mock('convex/react', () => ({ ConvexReactClient: class {} }));

type Integrations = typeof import('./integrations');
type IntegrationsSource = import('./integrations').IntegrationsSource;

/** A device's disk, which outlives the app. */
const diskOf = () => {
  const files = new Map<string, string>();
  return { files, store: { read: (id: string) => files.get(id) ?? null, write: (id: string, json: string) => void files.set(id, json) } };
};

/** A fresh copy of the app's module, as after a quit and a relaunch, keeping its sends on `disk`. */
async function launch(disk: ReturnType<typeof diskOf>['store']): Promise<Integrations> {
  vi.resetModules();
  const m = await import('./integrations');
  m.keepCaptainSends(disk);
  return m;
}

/** A connection to the backend the test takes down and brings back. */
function linkOf(up: boolean) {
  let on = up;
  const listeners = new Set<() => void>();
  return {
    connection: { up: () => on, subscribe: (l: () => void) => (listeners.add(l), () => void listeners.delete(l)) },
    set(next: boolean) {
      on = next;
      listeners.forEach((l) => l());
    },
  };
}

const viewOf = (id: string, messages: CaptainMessage[]): CaptainView => ({
  captain: { id, name: id, color: '#000', avatar: { emoji: '⭐' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0 },
  needs: [],
  crew: [],
  waitingOn: [],
  messages,
  before: null,
});

/** A source whose Captain sends hang until the test answers them, and whose transcript the test writes. */
function sourceOf(connection?: IntegrationsSource['connection'], transcript: () => CaptainMessage[] = () => []) {
  const sends: { resolve: () => void; reject: (e: Error) => void }[] = [];
  const sendCaptain = vi.fn((..._: unknown[]) => new Promise<void>((resolve, reject) => void sends.push({ resolve, reject })));
  const captain = vi.fn(async (id: string) => viewOf(id, transcript()));
  return { source: { sendCaptain, captain, ...(connection ? { connection } : {}) } as unknown as IntegrationsSource, sendCaptain, captain, sends };
}

const pending = (key: string, text: string): PendingCaptainSend => ({ text, key, at: Date.now(), sent: false, before: ['m1'] });
const lineOf = (p: PendingCaptainSend) => (p.failed ? 'failed' : p.sent ? 'sent' : p.waiting ? 'waiting' : 'sending');
const flush = () => new Promise((r) => setTimeout(r, 0));
const LOST = 'Connection lost while action was in flight';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a Captain message not yet confirmed survives a quit', () => {
  it('is still drawn after a relaunch, and the relaunched app sends it once, under the same key', async () => {
    const disk = diskOf();
    const before = await launch(disk.store);
    const offline = sourceOf(linkOf(false).connection);
    void before.sendToCaptain(offline.source, 'cap1', pending('k-quit', 'Hold the deploy until Mara says go'), { files: [{ fileId: 'f1', name: 'shot.png' }], ups: [] });
    expect(before.captainSendsOf('cap1').map(lineOf)).toEqual(['waiting']);
    expect(offline.sendCaptain).not.toHaveBeenCalled();

    const after = await launch(disk.store);
    expect(after.captainSendsOf('cap1').map((p) => [p.text, lineOf(p)])).toEqual([['Hold the deploy until Mara says go', 'waiting']]);
    const online = sourceOf();
    after.resumeCaptainSends(online.source);
    after.resumeCaptainSends(online.source);
    expect(online.sendCaptain).toHaveBeenCalledTimes(1);
    expect(online.sendCaptain).toHaveBeenLastCalledWith('cap1', 'Hold the deploy until Mara says go', 'k-quit', [{ fileId: 'f1', name: 'shot.png' }]);
    online.sends[0]!.resolve();
    await vi.waitFor(() => expect(after.captainSendsOf('cap1').map(lineOf)).toEqual(['sent']));
  });

  it('reads the transcript before sending one that had gone out, and sends no second copy when Capy has it', async () => {
    const disk = diskOf();
    const before = await launch(disk.store);
    const hung = sourceOf();
    void before.sendToCaptain(hung.source, 'cap2', pending('k-hung', 'Merge it once green'), { files: [], ups: [] });
    expect(hung.sendCaptain).toHaveBeenCalledTimes(1);

    const after = await launch(disk.store);
    const landed = sourceOf(undefined, () => [{ id: 'm2', mine: true, text: 'Merge it once green', at: 1, key: 'k-hung' }]);
    after.resumeCaptainSends(landed.source);
    await vi.waitFor(() => expect(after.captainSendsOf('cap2')).toHaveLength(0));
    expect(landed.captain).toHaveBeenCalledWith('cap2');
    expect(landed.sendCaptain).not.toHaveBeenCalled();
  });
});

describe('a Captain message sent offline', () => {
  it('waits for the connection instead of timing out into Not sent, then goes once', async () => {
    vi.useFakeTimers();
    const m = await launch(diskOf().store);
    const link = linkOf(false);
    const s = sourceOf(link.connection);
    void m.sendToCaptain(s.source, 'cap3', pending('k-offline', 'offline msg'), { files: [], ups: [] });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(m.captainSendsOf('cap3').map(lineOf)).toEqual(['waiting']);
    expect(s.sendCaptain).not.toHaveBeenCalled();
    link.set(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(s.sendCaptain).toHaveBeenCalledTimes(1);
    expect(m.captainSendsOf('cap3').map(lineOf)).toEqual(['sending']);
    s.sends[0]!.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(m.captainSendsOf('cap3').map(lineOf)).toEqual(['sent']);
  });

  it('never leaves Not sent beside the copy that landed: a failed message goes once the transcript shows its key', async () => {
    const m = await launch(diskOf().store);
    const s = sourceOf();
    void m.sendToCaptain(s.source, 'cap4', pending('k-late', 'Ship it'), { files: [], ups: [] });
    s.sends[0]!.reject(new Error('Capy said no'));
    await vi.waitFor(() => expect(m.captainSendsOf('cap4').map(lineOf)).toEqual(['failed']));
    m.settleCaptainSends('cap4', [{ id: 'm9', mine: true, text: 'Ship it', at: 2, key: 'k-late' }]);
    expect(m.captainSendsOf('cap4')).toHaveLength(0);
  });

  it('Retry after a send whose outcome was lost reads the transcript first, so it never makes a 4th copy', async () => {
    const m = await launch(diskOf().store);
    let transcript: CaptainMessage[] = [];
    const s = sourceOf(undefined, () => transcript);
    void m.sendToCaptain(s.source, 'cap5', pending('k-lost', 'Lost reply'), { files: [], ups: [] });
    for (let i = 0; i < 3; i++) {
      await vi.waitFor(() => expect(s.sends).toHaveLength(i + 1));
      s.sends[i]!.reject(new Error(LOST));
    }
    await vi.waitFor(() => expect(m.captainSendsOf('cap5').map(lineOf)).toEqual(['failed']));
    expect(s.sendCaptain).toHaveBeenCalledTimes(3);
    transcript = [{ id: 'm3', mine: true, text: 'Lost reply', at: 3, key: 'k-lost' }];
    await m.deliverToCaptain(s.source, 'cap5', 'k-lost');
    expect(s.sendCaptain).toHaveBeenCalledTimes(3);
    expect(m.captainSendsOf('cap5')).toHaveLength(0);
  });
});

describe(`an ${CANVAS_NAME} reply the server has not saved survives a quit`, () => {
  const item = { _id: 'item1', [CANVAS]: { canvasId: 'cv1', chatId: 'ch1' } };

  it('is drawn after a relaunch and sent again under its requestId', async () => {
    const disk = diskOf();
    const before = await launch(disk.store);
    void before.sendCanvasFrom({ sendCanvas: vi.fn(() => new Promise(() => undefined)) } as unknown as IntegrationsSource, item, 'Bigger logo', 'req-1');

    const after = await launch(disk.store);
    const Outbox = () => createElement('ul', null, after.useCanvasOutboxFrom(null).map((r) => createElement('li', { key: r.requestId }, `${r.text} · ${r.state}`)));
    expect(renderToStaticMarkup(createElement(Outbox))).toBe('<ul><li>Bigger logo · sending</li></ul>');
    const sendCanvas = vi.fn(async () => null);
    after.resumeCanvasSends({ sendCanvas } as unknown as IntegrationsSource, [], []);
    expect(sendCanvas).toHaveBeenCalledTimes(1);
    expect(sendCanvas).toHaveBeenLastCalledWith('item1', 'Bigger logo', 'req-1', undefined);
    await flush();
    expect(renderToStaticMarkup(createElement(Outbox))).toBe('<ul></ul>');
  });

  it('is only dropped, never sent again, when the server outbox or the chat already holds it', async () => {
    const disk = diskOf();
    const before = await launch(disk.store);
    const hang = { sendCanvas: vi.fn(() => new Promise(() => undefined)) } as unknown as IntegrationsSource;
    void before.sendCanvasFrom(hang, item, 'In the outbox', 'req-2');
    void before.sendCanvasFrom(hang, item, 'Already in the chat', 'req-3');

    const after = await launch(disk.store);
    const sendCanvas = vi.fn(async () => null);
    const row = { _id: 'o1', itemId: 'item1', canvasId: 'cv1', chatId: 'ch1', requestId: 'req-2', text: 'In the outbox', state: 'sending' as const, createdAt: 1 };
    const turn = { _id: 'item1', comments: [{ author: 'You', text: 'Already in the chat', createdAt: 2, requestId: 'req-3' }] } as unknown as import('./integrations').InboxItem;
    after.resumeCanvasSends({ sendCanvas } as unknown as IntegrationsSource, [row], [turn]);
    expect(sendCanvas).not.toHaveBeenCalled();
  });
});

describe('the connection state', () => {
  it('reads the source’s socket, so the Mac can say it’s offline', () => {
    vi.resetModules();
    return import('./integrations').then((m) => {
      const link = linkOf(false);
      const Line = ({ source }: { source: IntegrationsSource | null }) => createElement('b', null, m.useConnectedFrom(source) ? 'up' : 'down');
      expect(renderToStaticMarkup(createElement(Line, { source: { connection: link.connection } as unknown as IntegrationsSource }))).toBe('<b>down</b>');
      link.set(true);
      expect(renderToStaticMarkup(createElement(Line, { source: { connection: link.connection } as unknown as IntegrationsSource }))).toBe('<b>up</b>');
      expect(renderToStaticMarkup(createElement(Line, { source: null }))).toBe('<b>up</b>');
    });
  });
});
