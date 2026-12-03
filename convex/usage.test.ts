// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// Convex usage rules: syncs that change nothing leave the connection row alone, the agent's fast poll is one 30 s
// chain for a turn's first five minutes, the server's Captain poll yields to an app's own refresh and stops when
// nothing needs it, a Captain view waits on the server for a sent message instead of the app polling, and each
// connection syncs on its own chain at its usual pace while an app is open or a phone gets pushes, and every 10
// minutes from the cron while nothing listens.
import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';
import { sealedBefore } from './sealed.fixture';
import { CANVAS, CANVAS_NAME } from '../src/shared/canvasAgent';
import { slow } from '../scripts/testTimeout';

const modules = import.meta.glob('./**/*.ts');

/** A deployment with Capy connected in Settings → Agents, under the key the fake Capy here expects. */
async function capyTest() {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => ctx.db.insert('agentConnections', { kind: 'capy', label: 'Capy', secret: await sealedBefore('capy-test'), status: 'active', createdAt: 0, updatedAt: 0 }));
  return t;
}
type T = ReturnType<typeof convexTest>;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const connection = (t: T, provider: typeof CANVAS | 'slack' | 'google', extra: Record<string, unknown> = {}) =>
  t.run(async (ctx) => ctx.db.insert('connections', { provider, accountId: `${provider}-acct`, label: provider, status: 'active', accessToken: await sealedBefore('x'), createdAt: Date.now(), ...extra } as never)) as Promise<Id<'connections'>>;

const pending = (t: T, fn: string) =>
  t.run(async (ctx) => (await ctx.db.system.query('_scheduled_functions').collect()).filter((j) => j.name.endsWith(fn) && j.state.kind === 'pending'));

describe('finishing a sync', () => {
  it('leaves the row alone when nothing changed, and stamps it when it did, when it is 5 minutes old, or on a manual sync', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-10-21T18:00:00Z'), toFake: ['Date'] });
    const t = await capyTest();
    const at = Date.now() - 60_000;
    const id = await connection(t, 'slack', { lastSyncAt: at, meta: { users: { U1: 'Ana' } } });
    const row = () => t.run((ctx) => ctx.db.get(id));

    await t.mutation(internal.integrations.finishSync, { id, meta: { users: { U1: 'Ana' } } });
    expect((await row())!.lastSyncAt).toBe(at);

    await t.mutation(internal.integrations.finishSync, { id, meta: { users: { U1: 'Ana', U2: 'Bo' } } });
    expect(await row()).toMatchObject({ lastSyncAt: Date.now(), meta: { users: { U2: 'Bo' } } });

    vi.setSystemTime(Date.now() + 60_000);
    await t.mutation(internal.integrations.finishSync, { id, meta: { users: { U1: 'Ana', U2: 'Bo' } }, stamp: true });
    expect((await row())!.lastSyncAt).toBe(Date.now());

    const stamped = Date.now();
    vi.setSystemTime(stamped + 4 * 60_000);
    await t.mutation(internal.integrations.finishSync, { id, meta: { users: { U1: 'Ana', U2: 'Bo' } } });
    expect((await row())!.lastSyncAt).toBe(stamped);
    vi.setSystemTime(stamped + 5 * 60_000 + 1);
    await t.mutation(internal.integrations.finishSync, { id, meta: { users: { U1: 'Ana', U2: 'Bo' } } });
    expect((await row())!.lastSyncAt).toBe(Date.now());
  });

  it('records a new error at once, and the same error again only every 5 minutes', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-10-21T18:00:00Z'), toFake: ['Date'] });
    const t = await capyTest();
    const id = await connection(t, 'slack', { lastSyncAt: Date.now() });
    const first = Date.now();
    await t.mutation(internal.integrations.finishSync, { id, error: 'Slack 500' });
    expect(await t.run((ctx) => ctx.db.get(id))).toMatchObject({ status: 'error', error: 'Slack 500', errorAt: first });
    vi.setSystemTime(first + 60_000);
    await t.mutation(internal.integrations.finishSync, { id, error: 'Slack 500' });
    expect((await t.run((ctx) => ctx.db.get(id)))!.errorAt).toBe(first);
    await t.mutation(internal.integrations.finishSync, { id, error: 'Slack 401', signedOut: true });
    expect(await t.run((ctx) => ctx.db.get(id))).toMatchObject({ error: 'Slack 401', signedOut: true, errorAt: Date.now() });
    await t.mutation(internal.integrations.finishSync, { id });
    expect(await t.run((ctx) => ctx.db.get(id))).toMatchObject({ status: 'active', lastSyncAt: Date.now() });
  });
});

describe('canvas fast poll', () => {
  it('keeps one sync waiting 30 s out, however many syncs ask for it', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-10-21T18:00:00Z'), toFake: ['Date'] });
    const t = await capyTest();
    const id = await connection(t, CANVAS, { lastSyncAt: Date.now() });
    await t.mutation(internal.integrations.finishSync, { id, meta: {}, fastPoll: 30_000 });
    await t.mutation(internal.integrations.finishSync, { id, meta: {}, fastPoll: 30_000 });
    const jobs = await pending(t, 'syncConnection');
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.scheduledTime).toBe(Date.now() + 30_000);
    expect(jobs[0]!.args).toEqual([{ id }]);
  });

  it('polls fast only for turns that started in the last 5 minutes', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-10-21T18:00:00Z'), toFake: ['Date'] });
    const t = await capyTest();
    const id = await connection(t, CANVAS);
    const turn = (n: string, minutesAgo: number) => ({
      externalId: `turn:${n}`, kind: 'working' as const, title: 'Working…', body: '', author: CANVAS_NAME, context: 'cv', url: '', createdAt: Date.now() - minutesAgo * 60_000,
      [CANVAS]: { eventId: `e-${n}`, canvasId: 'cv', chatId: `ch-${n}`, turnId: n, outputs: [] },
    });
    const running = await t.mutation(internal.inbox.upsertCanvas, { connectionId: id, accountId: 'agent-acct', items: [turn('fresh', 4), turn('long', 6)] });
    const ids = await t.run(async (ctx) => Object.fromEntries((await ctx.db.query('inbox').collect()).map((i) => [i[CANVAS]!.turnId, i._id])));
    expect(running).toEqual(expect.arrayContaining([{ id: ids.fresh, recent: true, check: false }, { id: ids.long, recent: false, check: true }]));
  });
});

const raw = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: id, authorId: 'u', status: 'idle', archived: false, member: true, needsYou: false, crewNeedsYou: 0, crewCount: 1, hasUnreads: false, lastActivityAt: '2026-10-21T17:00:00Z', ...extra });

function capy(opts: { fail?: () => boolean; messages?: () => unknown[] } = {}) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const p = url.pathname.replace('/api/v1', '');
    calls.push(`${init?.method ?? 'GET'} ${p}`);
    if (opts.fail?.()) return new Response('', { status: 503 });
    const body = p === '/captains' ? { items: [raw('c1')] }
      : p === '/captains/c1' ? raw('c1')
      : p.endsWith('/digest') ? { markdown: '' }
      : p.endsWith('/crew') ? { items: [] }
      : p.endsWith('/messages') ? { items: opts.messages?.() ?? [] }
      : p.endsWith('/message') ? { id: '01M5G0AAAAAAAAAAAAAAAAAAAA', deduped: false }
      : null;
    return new Response(body ? JSON.stringify(body) : '', { status: body ? 200 : 404 });
  }));
  return calls;
}

const token = (t: T) => t.run((ctx) => ctx.db.insert('pushTokens', { token: 'ExponentPushToken[x]', createdAt: Date.now() }));

describe('the server Captain poll', () => {
  it('an app refresh pushes the waiting poll back instead of both asking Capy', async () => {
    const t = await capyTest();
    capy();
    await t.action(api.capy.list, {});
    const [first] = await pending(t, 'poll');
    expect(first).toBeDefined();
    await t.action(api.capy.list, {});
    const after = await pending(t, 'poll');
    expect(after).toHaveLength(1);
    expect(after[0]!._id).not.toBe(first!._id);
  });

  it('keeps going while a phone wants the badge, stops when nothing needs it, and survives a failed read', async () => {
    const t = await capyTest();
    let fail = false;
    capy({ fail: () => fail });
    await t.action(internal.capy.poll, {});
    expect(await pending(t, 'poll')).toHaveLength(0);

    await t.mutation(internal.capy.keepPolling, {});
    expect(await pending(t, 'poll')).toHaveLength(0);
    await token(t);
    await t.mutation(internal.capy.keepPolling, {});
    expect(await pending(t, 'poll')).toHaveLength(1);
    await t.mutation(internal.capy.keepPolling, {});
    expect(await pending(t, 'poll')).toHaveLength(1);

    await t.run(async (ctx) => { for (const j of await ctx.db.system.query('_scheduled_functions').collect()) if (j.state.kind === 'pending') await ctx.scheduler.cancel(j._id); });
    fail = true;
    await t.action(internal.capy.poll, {});
    expect(await pending(t, 'poll')).toHaveLength(1);
  });
});

describe('the sync budget', () => {
  const cancelAll = (t: T) => t.run(async (ctx) => { for (const j of await ctx.db.system.query('_scheduled_functions').collect()) if (j.state.kind === 'pending') await ctx.scheduler.cancel(j._id); });
  const delays = async (t: T) => (await pending(t, 'syncConnection')).map((j) => j.scheduledTime - Date.now()).sort((a, b) => a - b);

  it('costs one cron call every 10 minutes with nothing connected and no app open', async () => {
    const t = await capyTest();
    capy();
    await t.mutation(internal.integrations.keepSyncing, {});
    expect(await pending(t, 'syncConnection')).toHaveLength(0);
    expect(await pending(t, 'poll')).toHaveLength(0);
  });

  it('backs off to the cron while nothing listens, picks up at once when an app opens, and keeps one chain per connection while one is', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-10-21T18:00:00Z'), toFake: ['Date'] });
    const t = await capyTest();
    capy();
    const canvasId = await connection(t, CANVAS), google = await connection(t, 'google');

    await t.mutation(internal.integrations.keepSyncing, {});
    expect(await delays(t)).toEqual([0, 2000]);
    expect(await pending(t, 'poll')).toHaveLength(0);
    await cancelAll(t);
    await t.mutation(internal.integrations.finishSync, { id: canvasId, meta: {} });
    expect(await delays(t)).toEqual([]);

    await t.mutation(api.integrations.foreground, { hidden: true });
    expect(await delays(t)).toEqual([0, 0]);
    expect(await pending(t, 'poll')).toHaveLength(1);
    await cancelAll(t);
    await t.mutation(internal.integrations.finishSync, { id: canvasId, meta: {} });
    await t.mutation(internal.integrations.finishSync, { id: google, meta: {} });
    await t.mutation(internal.integrations.finishSync, { id: canvasId, meta: {} });
    expect(await delays(t)).toEqual([2 * 60_000, 5 * 60_000]);
    await t.action(internal.capy.poll, {});
    expect(await pending(t, 'poll')).toHaveLength(1);

    vi.setSystemTime(Date.now() + 12 * 60_000 + 1);
    await cancelAll(t);
    await t.mutation(internal.integrations.finishSync, { id: canvasId, meta: {} });
    expect(await delays(t)).toEqual([]);
    await t.action(internal.capy.poll, {});
    expect(await pending(t, 'poll')).toHaveLength(0);

    await token(t);
    await t.mutation(internal.integrations.finishSync, { id: canvasId, meta: {} });
    expect(await delays(t)).toEqual([2 * 60_000]);
    await t.mutation(internal.integrations.keepSyncing, {});
    expect(await delays(t)).toEqual([2000, 2 * 60_000]);
  });
});

describe('a Captain view after a send', () => {
  it('waits on the server until the sent message shows, in one call', async () => {
    const t = await capyTest();
    let reads = 0;
    const calls = capy({ messages: () => (++reads < 3 ? [] : [{ id: 'm9', source: 'user', text: 'Ship it', sender: null, createdAt: '2026-10-21T17:05:00Z' }]) });
    const view = await t.action(api.capy.view, { id: 'c1', landing: { text: ' Ship it ', before: [] } });
    expect(view.messages).toEqual([expect.objectContaining({ id: 'm9', mine: true, text: 'Ship it' })]);
    expect(calls.filter((c) => c.endsWith('/messages'))).toHaveLength(3);
  }, slow(10_000));
});
