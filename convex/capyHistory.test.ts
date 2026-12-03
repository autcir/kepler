/// <reference types="vite/client" />
// A busy Captain's chat: tool calls and agent notes never push your conversation out, its history is stored so
// rereads stay one transcript call, and scrolling up loads earlier messages.
import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';
import { keepEarlier, type CaptainMessage } from '../src/shared/captains';
import { sealedBefore } from './sealed.fixture';

const modules = import.meta.glob('./**/*.ts');

/** A deployment with Capy connected in Settings → Agents, under the key the fake Capy here expects. */
async function capyTest() {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => ctx.db.insert('agentConnections', { kind: 'capy', label: 'Capy', secret: await sealedBefore('capy-test'), status: 'active', createdAt: 0, updatedAt: 0 }));
  return t;
}

const ev = (i: number) => `01M6${String(i).padStart(22, '0')}`;
type Row = { ev: string; id: string; source: string; tool?: string; text: string; sender?: { id: string } | null; createdAt: string };

/** A Captain's transcript, oldest first: `talk` rounds of you then the Captain (with tool calls between), then `busy` rows of tool calls and agent notes. */
function thread(talk: number, busy: number): Row[] {
  const rows: Row[] = [];
  const add = (r: Omit<Row, 'ev' | 'createdAt'>) => rows.push({ ...r, ev: ev(rows.length), createdAt: new Date(Date.parse('2026-10-31T10:00:00Z') + rows.length * 1000).toISOString() });
  for (let i = 0; i < talk; i++) {
    add({ id: ev(rows.length), source: 'user', text: `ask ${i}`, sender: null });
    add({ id: `toolu_a${i}`, source: 'tool', tool: 'execute', text: '' });
    add({ id: ev(rows.length), source: 'assistant', text: `reply ${i}` });
  }
  for (let i = 0; i < busy; i++) add(i % 10 === 9 ? { id: ev(rows.length), source: 'user', text: `note ${i}`, sender: { id: 'jam_major' } } : { id: `toolu_b${i}`, source: 'tool', tool: 'execute', text: '' });
  return rows;
}

/** Capy's API over `rows`: pages of at most 100 rows before a cursor, newest last, like limit=200. */
function capy(rows: Row[]) {
  const pages: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const p = url.pathname.replace('/api/v1', '');
    let body: unknown = null;
    if (p === '/captains/cap1') body = { id: 'cap1', name: 'Quill', authorId: 'u', status: 'working', archived: false, member: true, needsYou: false, crewNeedsYou: 0, crewCount: 2, hasUnreads: false, lastActivityAt: '2026-10-31T18:00:00Z' };
    else if (p === '/captains/jam_major') body = { id: 'jam_major', name: 'Juniper', authorId: 'u', status: 'idle', archived: false, member: false, needsYou: false, crewNeedsYou: 0, crewCount: 0, hasUnreads: false, lastActivityAt: '2026-10-31T18:00:00Z' };
    else if (p.endsWith('/digest')) body = { markdown: '' };
    else if (p.endsWith('/crew')) body = { items: [] };
    else if (p.endsWith('/messages')) {
      const before = url.searchParams.get('before')!, limit = Math.min(Number(url.searchParams.get('limit')), 200) / 2;
      pages.push(before);
      const older = rows.filter((r) => r.ev < before), page = older.slice(-limit);
      body = { items: page.map(({ ev: _, ...r }) => r), cursor: null, beforeCursor: older.length > page.length ? page[0]!.ev : null };
    }
    return new Response(body ? JSON.stringify(body) : '', { status: body ? 200 : 404 });
  }));
  return pages;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const talk = (ms: CaptainMessage[]) => ms.filter((m) => !m.from);

describe('a busy Captain’s history', () => {
  it('reaches back past tool calls and agent notes to your last 30 messages and replies, notes still folded in between', async () => {
    const t = await capyTest();
    const rows = thread(40, 250);
    const pages = capy(rows);
    const view = await t.action(api.capy.view, { id: 'cap1' });
    expect(talk(view.messages)).toHaveLength(30);
    expect(talk(view.messages).at(-1)).toMatchObject({ text: 'reply 39', mine: false });
    expect(talk(view.messages)[0]).toMatchObject({ text: 'ask 25', mine: true });
    expect(view.messages.filter((m) => m.from)).toHaveLength(25);
    expect(view.messages.find((m) => m.from)!.from).toBe('Juniper → Quill');
    expect(view.before).toBe(talk(view.messages)[0]!.id);
    expect(pages).toHaveLength(3);
  });

  it('rereads in one transcript call while its newest page still reaches the stored history, and pages back again once it doesn’t', async () => {
    const t = await capyTest();
    const rows = thread(40, 250);
    const pages = capy(rows);
    const first = await t.action(api.capy.view, { id: 'cap1' });
    pages.length = 0;
    expect((await t.action(api.capy.view, { id: 'cap1' })).messages).toEqual(first.messages);
    expect(pages).toHaveLength(1);

    const more = thread(40, 250 + 60).slice(rows.length);
    rows.push(...more);
    pages.length = 0;
    const later = await t.action(api.capy.view, { id: 'cap1' });
    expect(pages).toHaveLength(1);
    expect(talk(later.messages)).toEqual(talk(first.messages));
    expect(later.messages.filter((m) => m.from)).toHaveLength(31);

    rows.push(...thread(40, 250 + 60 + 150).slice(rows.length));
    pages.length = 0;
    await t.action(api.capy.view, { id: 'cap1' });
    expect(pages).toHaveLength(3);
    pages.length = 0;
    await t.action(api.capy.view, { id: 'cap1' });
    expect(pages).toHaveLength(1);
  });

  it('shows a quiet Captain’s whole history from its newest page, storing nothing', async () => {
    const t = await capyTest();
    const pages = capy(thread(5, 10));
    const view = await t.action(api.capy.view, { id: 'cap1' });
    expect(talk(view.messages)).toHaveLength(10);
    expect(view.before).toBeNull();
    expect(pages).toHaveLength(1);
    expect(await t.run((ctx) => ctx.db.query('captainHistory').collect())).toEqual([]);
  });

  it('loads 30 earlier messages at a time from where the view stops, down to the start', async () => {
    const t = await capyTest();
    capy(thread(40, 250));
    const view = await t.action(api.capy.view, { id: 'cap1' });
    const back = await t.action(api.capy.earlier, { id: 'cap1', before: view.before! });
    expect(back.messages.map((m) => m.text)).toEqual(Array.from({ length: 25 }, (_, i) => [`ask ${i}`, `reply ${i}`]).flat().slice(-30));
    const rest = await t.action(api.capy.earlier, { id: 'cap1', before: back.before! });
    expect(rest.messages.map((m) => m.text)).toEqual(Array.from({ length: 10 }, (_, i) => [`ask ${i}`, `reply ${i}`]).flat());
    expect(rest.before).toBeNull();
    await expect(t.action(api.capy.earlier, { id: 'cap1', before: '../x' })).rejects.toThrow(/isn’t a place/);
  });
});

describe('earlier messages you loaded', () => {
  const m = (id: string): CaptainMessage => ({ id, mine: true, text: id, at: 0 });
  it('keep the view’s messages that a reread pushed out, so nothing goes missing between them', () => {
    expect(keepEarlier([m('a'), m('b')], [m('c'), m('d'), m('e')], [m('e'), m('f')])).toEqual([m('a'), m('b'), m('c'), m('d')]);
    expect(keepEarlier([m('a')], [m('b')], [m('b'), m('c')])).toEqual([m('a')]);
    expect(keepEarlier([], [m('c'), m('d')], [m('e')])).toEqual([]);
  });
});
