// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// The apps draw a Slack reply with you on its connection (name and picture) before the server copy lands, so the list
// of connections says who you are on each Slack one, the same person the reply's posted copy names.
import { convexTest } from 'convex-test';
import { defineSchema } from 'convex/server';
import { describe, expect, it } from 'vitest';
import { api } from './_generated/api';
import { integrationTables } from './integrationsSchema';
import { selfOf } from './providers/slack';
import base from './schema';
import { sealedBefore } from './sealed.fixture';

const schema = defineSchema({ ...base.tables, ...integrationTables });
const modules = import.meta.glob('./**/*.ts');
const MARA = { name: 'Mara Lind', avatar: 'https://avatars.example/mara-48.png' };

async function setup(users: Record<string, { name: string; avatar?: string }>) {
  const t = convexTest(schema, modules);
  await t.mutation(api.data.init, {});
  await t.run(async (ctx) => ctx.db.insert('connections', { provider: 'slack', accountId: 'T1:U1', label: 'Example', status: 'active', accessToken: await sealedBefore('xoxp-own'), createdAt: 1, meta: { userId: 'U1', teamId: 'T1', users } } as never));
  return t;
}
const slackRow = async (t: ReturnType<typeof convexTest>) => (await t.query(api.integrations.list, {})).connections.find((c) => c.provider === 'slack')!;

describe('you on a Slack connection', () => {
  it('is listed with your name and picture once the sync knows you', async () => {
    expect((await slackRow(await setup({ U1: MARA, U2: { name: 'Theo Park' } }))).me).toEqual(MARA);
  });

  it('is left out until then', async () => {
    expect(await slackRow(await setup({ U2: { name: 'Theo Park' } }))).not.toHaveProperty('me');
  });

  it('is the person meta.users holds for the connection\'s own user id', () => {
    expect(selfOf({ userId: 'U1', users: { U1: MARA } })).toEqual(MARA);
    expect(selfOf({ users: { U1: MARA } })).toBeUndefined();
    expect(selfOf(undefined)).toBeUndefined();
  });
});
