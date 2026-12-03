// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { defineSchema } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { integrationTables } from './integrationsSchema';
import { canEdit, ownMessage } from './providers/slack';
import { mentionsIn, ownComment } from './providers/asana';
import base from './schema';
import { sealedBefore } from './sealed.fixture';

const schema = defineSchema({ ...base.tables, ...integrationTables });
const modules = import.meta.glob('./**/*.ts');
const NOW = Date.parse('2026-10-21T18:00:00Z');

type Route = (url: URL, init?: RequestInit) => unknown;
let routes: [RegExp, Route][] = [];
const calls: { url: string; method: string; body?: any }[] = [];

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  calls.length = 0;
  routes = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    calls.push({ url: `${url.origin}${url.pathname}`, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    const hit = routes.find(([re]) => re.test(url.href));
    if (!hit) return new Response(JSON.stringify({ error: `unmocked ${url.href}` }), { status: 404 });
    const body = hit[1](url, init);
    if (body instanceof Response) return body;
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const TS = '1792605600.000100', OTHER = '1792605660.000200';
const SCOPES = 'search:read,users:read,chat:write,im:history,reactions:write';

async function slackItem(t: ReturnType<typeof convexTest>, scope: string | undefined = SCOPES, externalId = `T1:U1:D1:dm`) {
  return t.run(async (ctx) => {
    const connectionId = await ctx.db.insert('connections', {
      provider: 'slack', accountId: 'T1:U1', label: 'Firecrawl', status: 'active', accessToken: await sealedBefore('secret-access'), createdAt: NOW,
      meta: { userId: 'U1', teamId: 'T1', users: { U1: { name: 'Mara' }, U2: { name: 'Ana' } } }, ...(scope === undefined ? {} : { scope }),
    } as never);
    const id = await ctx.db.insert('inbox', {
      provider: 'slack', connectionId, externalId, kind: externalId.endsWith(':dm') ? 'dm' : 'reaction', title: 'hi @Ana', body: 'hi @Ana', author: 'Mara', context: 'Direct message',
      url: 'https://x.slack.com/archives/D1/p1', createdAt: NOW, read: true, archived: false,
    } as never);
    return id as Id<'inbox'>;
  });
}

/** Slack with your message TS ("hi <@U2>") and Ana's OTHER in the DM; chat.update and chat.delete answer `answer`. */
function slack(answer: Record<string, unknown> = { ok: true }, text = 'hi <@U2>') {
  const messages = () => [{ ts: TS, user: 'U1', text }, { ts: OTHER, user: 'U2', text: 'sure' }];
  routes = [
    [/conversations\.replies/, (url) => ({ ok: true, messages: messages().filter((m) => m.ts === url.searchParams.get('ts')) })],
    [/conversations\.history/, () => ({ ok: true, messages: messages().reverse() })],
    [/chat\.(update|delete)/, (_, init) => {
      const b = JSON.parse(String(init?.body));
      if (answer.ok && b.text) text = b.text;
      return answer;
    }],
  ];
}

describe('editing and deleting your own Slack messages', () => {
  it('marks only your messages editable, and only when the token has chat:write', () => {
    expect(canEdit(SCOPES)).toBe(true);
    expect(canEdit('search:read,im:history')).toBe(false);
    expect(canEdit(undefined)).toBe(true);
    expect(ownMessage({ user: 'U1' }, 'U1')).toBe(true);
    expect(ownMessage({ user: 'U2' }, 'U1')).toBe(false);
    expect(ownMessage({ user: 'U1', subtype: 'bot_message' }, 'U1')).toBe(false);
    expect(ownMessage({ user: 'U1' }, undefined)).toBe(false);
  });

  it('edits your message with chat.update, keeping its mentions, and returns the conversation', async () => {
    slack();
    const t = convexTest(schema, modules);
    const id = await slackItem(t);
    const thread = await t.action(api.inbox.thread, { id });
    expect(thread?.map((m) => [m.ts, m.editable ?? false])).toEqual([[TS, true], [OTHER, false]]);
    const after = await t.action(api.inbox.editMessage, { id, message: TS, text: 'hi @Ana, done' });
    expect(calls.find((c) => c.url.endsWith('chat.update'))?.body).toEqual({ channel: 'D1', ts: TS, text: 'hi <@U2>, done' });
    expect(after?.find((m) => m.ts === TS)).toMatchObject({ text: 'hi @Ana, done', mine: true, editable: true });
  });

  it('refuses someone else’s message without calling chat.update or chat.delete', async () => {
    slack();
    const t = convexTest(schema, modules);
    const id = await slackItem(t);
    await expect(t.action(api.inbox.editMessage, { id, message: OTHER, text: 'mine now' })).rejects.toThrow(/only change your own/);
    await expect(t.action(api.inbox.deleteMessage, { id, message: OTHER })).rejects.toThrow(/only change your own/);
    expect(calls.some((c) => /chat\.(update|delete)/.test(c.url))).toBe(false);
  });

  it('asks you to reconnect when the token lacks chat:write, and offers no edits', async () => {
    slack();
    const t = convexTest(schema, modules);
    const id = await slackItem(t, 'search:read,im:history');
    expect((await t.action(api.inbox.thread, { id }))?.some((m) => m.editable)).toBe(false);
    await expect(t.action(api.inbox.editMessage, { id, message: TS, text: 'x' })).rejects.toThrow(/Reconnect Slack.*chat:write/);
    expect(calls.some((c) => c.url.endsWith('chat.update'))).toBe(false);
  });

  it('reports Slack’s refusal so the app can roll back, and leaves the item alone', async () => {
    slack({ ok: false, error: 'edit_window_closed' });
    const t = convexTest(schema, modules);
    const id = await slackItem(t, SCOPES, `T1:U1:D1:${TS}:reactions`);
    await expect(t.action(api.inbox.editMessage, { id, message: TS, text: 'too late' })).rejects.toThrow(/no longer lets you edit/);
    expect(await t.run((ctx) => ctx.db.get(id))).toMatchObject({ body: 'hi @Ana', archived: false });
  });

  it('updates and archives an item about your message as you edit and delete it', async () => {
    slack();
    const t = convexTest(schema, modules);
    const id = await slackItem(t, SCOPES, `T1:U1:D1:${TS}:reactions`);
    await t.action(api.inbox.editMessage, { id, message: TS, text: 'hello @Ana' });
    expect(await t.run((ctx) => ctx.db.get(id))).toMatchObject({ body: 'hello @Ana', title: 'hello @Ana' });
    await t.action(api.inbox.deleteMessage, { id, message: TS });
    expect(calls.find((c) => c.url.endsWith('chat.delete'))?.body).toEqual({ channel: 'D1', ts: TS });
    expect(await t.run((ctx) => ctx.db.get(id))).toMatchObject({ archived: true });
  });

  it('won’t save an empty message', async () => {
    slack();
    const t = convexTest(schema, modules);
    const id = await slackItem(t);
    await expect(t.action(api.inbox.editMessage, { id, message: TS, text: '   ' })).rejects.toThrow(/can’t be empty/);
    expect(calls).toHaveLength(0);
  });
});

describe('editing and deleting your own Asana comments', () => {
  const stories: Record<string, any> = {
    S1: { gid: 'S1', resource_subtype: 'comment_added', created_by: { gid: 'A1' }, text: '@Ana take a look', html_text: '<body><a data-asana-gid="1202" data-asana-type="user">@Ana</a> take a look</body>' },
    S2: { gid: 'S2', resource_subtype: 'comment_added', created_by: { gid: 'A2' }, text: 'ok', html_text: '<body>ok</body>' },
  };
  async function asanaItem(t: ReturnType<typeof convexTest>) {
    return t.run(async (ctx) => {
      const connectionId = await ctx.db.insert('connections', { provider: 'asana', accountId: 'A1', label: 'Firecrawl', status: 'active', accessToken: await sealedBefore('secret-access'), createdAt: NOW, meta: { userGid: 'A1', name: 'Mara', workspaces: [] } } as never);
      return (await ctx.db.insert('inbox', {
        provider: 'asana', connectionId, externalId: 'A1:task:T1', kind: 'assigned', title: 'Hero', body: '', author: 'Ana', context: 'Site', url: 'https://app.asana.com/0/0/T1', createdAt: NOW, read: true, archived: false,
        comments: [{ gid: 'S1', author: 'Mara', text: '@Ana take a look', createdAt: NOW, mine: true }, { gid: 'S2', author: 'Ana', text: 'ok', createdAt: NOW }],
      } as never)) as Id<'inbox'>;
    });
  }
  beforeEach(() => {
    routes = [[/stories\/(S\d)/, (url, init) => {
      const gid = /stories\/(S\d)/.exec(url.pathname)![1]!;
      if (init?.method === 'PUT') return { data: { ...stories[gid], text: '@Ana have a look', html_text: '<body><a data-asana-gid="1202" data-asana-type="user">@Ana</a> have a look</body>' } };
      if (init?.method === 'DELETE') return { data: {} };
      return { data: stories[gid] };
    }]];
  });

  it('knows your comments and keeps their mentions', () => {
    expect(ownComment(stories.S1, 'A1')).toBe(true);
    expect(ownComment(stories.S2, 'A1')).toBe(false);
    expect(ownComment({ ...stories.S1, resource_subtype: 'assigned' }, 'A1')).toBe(false);
    expect(mentionsIn(stories.S1.html_text)).toEqual([{ id: '1202', name: 'Ana' }]);
  });

  it('edits your comment through its story and marks it edited on the item', async () => {
    const t = convexTest(schema, modules);
    const id = await asanaItem(t);
    expect(await t.action(api.inbox.editMessage, { id, message: 'S1', text: '@Ana have a look' })).toBeNull();
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ url: 'https://app.asana.com/api/1.0/stories/S1', body: { data: { html_text: '<body><a data-asana-gid="1202"/> have a look</body>' } } });
    expect((await t.run((ctx) => ctx.db.get(id)))?.comments?.[0]).toMatchObject({ gid: 'S1', text: '@Ana have a look', edited: true });
  });

  it('deletes your comment, and refuses to touch anyone else’s', async () => {
    const t = convexTest(schema, modules);
    const id = await asanaItem(t);
    await expect(t.action(api.inbox.editMessage, { id, message: 'S2', text: 'nope' })).rejects.toThrow(/only change your own/);
    await expect(t.action(api.inbox.deleteMessage, { id, message: 'S2' })).rejects.toThrow(/only change your own/);
    expect(calls.some((c) => c.method !== 'GET')).toBe(false);
    await t.action(api.inbox.deleteMessage, { id, message: 'S1' });
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual(['https://app.asana.com/api/1.0/stories/S1']);
    expect((await t.run((ctx) => ctx.db.get(id)))?.comments?.map((c) => c.gid)).toEqual(['S2']);
  });
});
