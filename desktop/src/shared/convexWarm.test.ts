// A screen you come back to draws its last data at once: the client keeps a query a screen let go of subscribed for a
// while, and remembers its last result after that (convexClient.ts keepWarm).
import type { ConvexReactClient } from 'convex/react';
import { getFunctionName, makeFunctionReference, type FunctionReference } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepWarm, lastResult, REMEMBERED, WARM_MAX, WARM_MS } from './convexClient';

/** A client whose queries hold a result only while something listens, as Convex's does. */
function fakeClient() {
  const listeners = new Map<string, number>();
  const results = new Map<string, unknown>();
  const keyOf = (query: unknown, args: unknown) => `${getFunctionName(query as FunctionReference<'query'>)}|${JSON.stringify(args ?? {})}`;
  const client = {
    watchQuery(query: unknown, args?: unknown) {
      const k = keyOf(query, args);
      return {
        onUpdate: () => {
          listeners.set(k, (listeners.get(k) ?? 0) + 1);
          return () => {
            const n = (listeners.get(k) ?? 1) - 1;
            if (n) listeners.set(k, n);
            else listeners.delete(k), results.delete(k);
          };
        },
        localQueryResult: () => (listeners.has(k) ? results.get(k) : undefined),
      };
    },
  };
  return { client: client as unknown as ConvexReactClient, listeners, results, keyOf };
}

const inbox = makeFunctionReference<'query'>('inbox:list');
const chat = makeFunctionReference<'query'>('capy:thread');

describe('keepWarm', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps a query a screen left subscribed, live and answering, for WARM_MS', () => {
    const { client, listeners, results } = fakeClient();
    keepWarm(client);
    const off = client.watchQuery(inbox, { key: 'k' }).onUpdate(() => undefined);
    results.set('inbox:list|{"key":"k"}', ['row']);
    off();
    expect(listeners.get('inbox:list|{"key":"k"}')).toBe(1);
    expect(client.watchQuery(inbox, { key: 'k' }).localQueryResult()).toEqual(['row']);
    vi.advanceTimersByTime(WARM_MS - 1);
    expect(listeners.has('inbox:list|{"key":"k"}')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(listeners.has('inbox:list|{"key":"k"}')).toBe(false);
  });

  it('coming back reuses the warm subscription instead of adding another, and leaving again restarts the clock', () => {
    const { client, listeners } = fakeClient();
    keepWarm(client);
    const k = 'inbox:list|{"key":"k"}';
    client.watchQuery(inbox, { key: 'k' }).onUpdate(() => undefined)();
    vi.advanceTimersByTime(WARM_MS - 10);
    const off = client.watchQuery(inbox, { key: 'k' }).onUpdate(() => undefined);
    expect(listeners.get(k)).toBe(1);
    vi.advanceTimersByTime(WARM_MS);
    expect(listeners.get(k)).toBe(1);
    off();
    vi.advanceTimersByTime(WARM_MS - 10);
    expect(listeners.get(k)).toBe(1);
    vi.advanceTimersByTime(10);
    expect(listeners.has(k)).toBe(false);
  });

  it('holds nothing extra while another screen still watches the query', () => {
    const { client, listeners } = fakeClient();
    keepWarm(client);
    const k = 'inbox:list|{"key":"k"}';
    const a = client.watchQuery(inbox, { key: 'k' }).onUpdate(() => undefined);
    const b = client.watchQuery(inbox, { key: 'k' }).onUpdate(() => undefined);
    a();
    expect(listeners.get(k)).toBe(1);
    b();
    expect(listeners.get(k)).toBe(1);
  });

  it('keeps at most WARM_MAX queries no screen watches, letting the least recently left go first', () => {
    const { client, listeners } = fakeClient();
    keepWarm(client);
    for (let i = 0; i <= WARM_MAX; i++) client.watchQuery(chat, { key: 'k', threadId: `t${i}` }).onUpdate(() => undefined)();
    expect(listeners.size).toBe(WARM_MAX);
    expect(listeners.has('capy:thread|{"key":"k","threadId":"t0"}')).toBe(false);
    expect(listeners.has(`capy:thread|{"key":"k","threadId":"t${WARM_MAX}"}`)).toBe(true);
  });

  it('remembers a query’s last result for lastResult once it is no longer subscribed, while the query itself answers nothing', () => {
    const { client, results } = fakeClient();
    keepWarm(client);
    const k = 'inbox:list|{"key":"k"}';
    const watch = client.watchQuery(inbox, { key: 'k' });
    const off = watch.onUpdate(() => undefined);
    results.set(k, ['old']);
    expect(watch.localQueryResult()).toEqual(['old']);
    off();
    vi.advanceTimersByTime(WARM_MS);
    expect(client.watchQuery(inbox, { key: 'k' }).localQueryResult()).toBeUndefined();
    expect(lastResult(client, inbox, { key: 'k' })).toEqual(['old']);
    const again = client.watchQuery(inbox, { key: 'k' });
    again.onUpdate(() => undefined);
    results.set(k, ['new']);
    expect(again.localQueryResult()).toEqual(['new']);
    expect(lastResult(client, inbox, { key: 'k' })).toEqual(['new']);
  });

  it('remembers at most REMEMBERED results, forgetting the least recently read first', () => {
    const { client, results, keyOf } = fakeClient();
    keepWarm(client, { ms: 0, max: 0, remembered: REMEMBERED });
    for (let i = 0; i <= REMEMBERED; i++) {
      const args = { key: 'k', threadId: `t${i}` };
      const watch = client.watchQuery(chat, args);
      const off = watch.onUpdate(() => undefined);
      results.set(keyOf(chat, args), i);
      watch.localQueryResult();
      off();
    }
    expect(lastResult(client, chat, { key: 'k', threadId: 't0' })).toBeUndefined();
    expect(lastResult(client, chat, { key: 'k', threadId: 't1' })).toBe(1);
  });

  it('forgets every warm query and remembered result when another account opens', () => {
    const { client, listeners, results } = fakeClient();
    const warm = keepWarm(client);
    const k = 'inbox:list|{"key":"k"}';
    const watch = client.watchQuery(inbox, { key: 'k' });
    const off = watch.onUpdate(() => undefined);
    results.set(k, ['mine']);
    watch.localQueryResult();
    off();
    warm.clear();
    expect(listeners.size).toBe(0);
    expect(lastResult(client, inbox, { key: 'k' })).toBeUndefined();
  });

  it('a held client is emptied by forgetAccountCaches', async () => {
    vi.resetModules();
    const made: { watch: ReturnType<typeof fakeClient> }[] = [];
    vi.doMock('convex/react', () => ({
      ConvexReactClient: class {
        constructor() {
          const fake = fakeClient();
          made.push({ watch: fake });
          return Object.assign(this, fake.client, { close: () => Promise.resolve() });
        }
      },
    }));
    const { holdClient } = await import('./convexClient');
    const { forgetAccountCaches } = await import('./accountCaches');
    const { client, release } = holdClient('https://warm.convex.cloud');
    client.watchQuery(inbox, { key: 'k' }).onUpdate(() => undefined)();
    expect(made[0].watch.listeners.size).toBe(1);
    forgetAccountCaches();
    expect(made[0].watch.listeners.size).toBe(0);
    release();
    vi.doUnmock('convex/react');
  });
});
