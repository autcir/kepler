// Regression tests for fast switching between Captains (and answers that come back late), and for marking a
// Captain read only when it shows something unread.
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CaptainView } from './captains';
import { CAPTAIN_READ_MS, CAPTAIN_SETTLE_MS, useCaptainFrom, useMarkCaptainRead, type IntegrationsSource } from './integrations';
import { mount, settle } from './testRoot';

vi.mock('convex/react', () => ({ ConvexReactClient: class {} }));

const viewOf = (id: string): CaptainView => ({
  captain: { id, name: id, color: '#000', avatar: { emoji: '⭐' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0 },
  needs: [],
  crew: [],
  waitingOn: [],
  messages: [{ id: id + '-m1', mine: false, text: 'Hi from ' + id, at: 1 }],
  before: null,
});

/** A source whose Captain reads hang until the test answers them. */
function sourceOf() {
  const reads = new Map<string, { resolve: (v: CaptainView) => void; reject: (e: Error) => void }>();
  const captain = vi.fn((id: string) => new Promise<CaptainView>((resolve, reject) => void reads.set(id, { resolve, reject })));
  return { source: { captain } as unknown as IntegrationsSource, captain, reads };
}

type Read = ReturnType<typeof useCaptainFrom>;
function chatOf(source: IntegrationsSource) {
  const seen: Read[] = [];
  const Chat = ({ id }: { id: string }) => (seen.push(useCaptainFrom(source, id)), null);
  return { el: (id: string) => createElement(Chat, { id }), last: () => seen.at(-1)! };
}

afterEach(() => vi.restoreAllMocks());

describe('Captain reads while you switch fast', () => {
  it('reads only the Captain you stop on, not every one you pass', async () => {
    const { source, captain } = sourceOf();
    const chat = chatOf(source);
    const root = await mount(chat.el('a1'));
    for (const id of ['a2', 'a3', 'a4', 'a5']) {
      await settle(30);
      await root.render(chat.el(id));
    }
    await settle(CAPTAIN_SETTLE_MS + 60);
    expect(captain.mock.calls.map(([id]) => id)).toEqual(['a5']);
    await root.unmount();
  });

  it('drops a late answer for a Captain you left, keeping what the one on screen shows', async () => {
    const { source, captain, reads } = sourceOf();
    const chat = chatOf(source);
    const root = await mount(chat.el('b1'));
    await settle(CAPTAIN_SETTLE_MS + 30);
    expect(captain).toHaveBeenLastCalledWith('b1');
    await root.render(chat.el('b2'));
    await settle(CAPTAIN_SETTLE_MS + 30);
    expect(captain).toHaveBeenLastCalledWith('b2');
    reads.get('b2')!.reject(new Error('Capy is down'));
    await settle();
    expect(chat.last().error).toBe('Capy is down');
    reads.get('b1')!.resolve(viewOf('b1'));
    await settle();
    expect(chat.last().error).toBe('Capy is down');
    expect(chat.last().view?.captain.id).not.toBe('b1');
    await root.unmount();
  });
});

describe('marking a Captain read', () => {
  function readerOf() {
    const readCaptain = vi.fn(async () => null);
    const onRead = vi.fn();
    const source = { readCaptain } as unknown as IntegrationsSource;
    const Pane = ({ id, unread, newest }: { id: string; unread: boolean; newest?: string }) => (useMarkCaptainRead(source, id, unread, newest, onRead), null);
    return { readCaptain, onRead, el: (id: string, unread: boolean, newest?: string) => createElement(Pane, { id, unread, newest }) };
  }

  it('costs no call for a Captain with nothing unread', async () => {
    const r = readerOf();
    const root = await mount(r.el('r1', false, 'm9'));
    await settle(CAPTAIN_READ_MS + 50);
    expect(r.readCaptain).not.toHaveBeenCalled();
    await root.unmount();
  });

  it('marks an unread Captain read once it has stayed open, and only once for the same messages', async () => {
    const r = readerOf();
    const root = await mount(r.el('r2', true, 'm1'));
    await settle(CAPTAIN_READ_MS + 50);
    expect(r.readCaptain).toHaveBeenCalledTimes(1);
    expect(r.onRead).toHaveBeenCalledTimes(1);
    await root.render(r.el('r2', true, 'm1'));
    await settle(CAPTAIN_READ_MS + 50);
    expect(r.readCaptain).toHaveBeenCalledTimes(1);
    await root.render(r.el('r2', true, 'm2'));
    await settle(CAPTAIN_READ_MS + 50);
    expect(r.readCaptain).toHaveBeenCalledTimes(2);
    await root.unmount();
  });

  it('marks nothing for a Captain you pass through on the way to another', async () => {
    const r = readerOf();
    const root = await mount(r.el('r3', true, 'm1'));
    await settle(CAPTAIN_READ_MS / 3);
    await root.render(r.el('r4', true, 'm1'));
    await settle(CAPTAIN_READ_MS + 50);
    expect(r.readCaptain.mock.calls).toEqual([['r4']]);
    await root.unmount();
  });
});
