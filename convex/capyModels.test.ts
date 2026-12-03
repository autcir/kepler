/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';
import { sealedBefore } from './sealed.fixture';

const modules = import.meta.glob('./**/*.ts');

afterEach(() => vi.unstubAllGlobals());

describe('model defaults', () => {
  it('keeps the workspace’s and each agent’s model and the Capy project, and clears them back to Capy’s', async () => {
    const t = convexTest(schema, modules);
    const opus = { modelId: 'anthropic/claude-opus-5-5', reasoningMode: 'high' as const };
    await t.mutation(api.capyModels.setDefault, { target: 'workspace', model: opus });
    await t.mutation(api.capyModels.setDefault, { target: 'agent:cap1', model: { modelId: 'openai/gpt-6.2-sol', modes: { fast: true } } });
    await t.mutation(api.capyModels.setProject, { projectId: 'proj_1' });
    expect(await t.query(api.capyModels.defaults, {})).toEqual({ workspace: opus, agents: { cap1: { modelId: 'openai/gpt-6.2-sol', modes: { fast: true } } }, projectId: 'proj_1' });
    await t.mutation(api.capyModels.setDefault, { target: 'agent:cap1', model: null });
    await t.mutation(api.capyModels.setProject, { projectId: null });
    expect(await t.query(api.capyModels.defaults, {})).toEqual({ workspace: opus, agents: {}, projectId: null });
    await expect(t.mutation(api.capyModels.setDefault, { target: 'project', model: opus })).rejects.toThrow(/Unknown default/);
  });

  it('reads Capy’s catalog through the Capy connection', async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => ctx.db.insert('agentConnections', { kind: 'capy', label: 'Capy', secret: await sealedBefore('capy-test'), status: 'active', createdAt: 0, updatedAt: 0 }));
    const item = { id: 'zai/glm-5.3', name: 'GLM 5.3', billing: 'OpenRouter key', route: 'openrouter', reasoningModes: ['low', 'high'], fast: false, pro: false, ultrafast: false };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [item], default: { modelId: 'zai/glm-5.3', source: 'organization', extra: 1 } }), { status: 200 })));
    expect(await t.action(api.capyModels.list, {})).toEqual({ items: [item], default: { modelId: 'zai/glm-5.3', source: 'organization' } });
  });
});
