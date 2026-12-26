import { beforeEach, expect, test, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getOrganisationAgents: vi.fn(),
  getProjects: vi.fn(),
  getTasks: vi.fn(),
  deleteTask: vi.fn(async () => ({})),
  getGovernorSummary: vi.fn(),
  getStorePlugins: vi.fn(),
  getStoreMcpServers: vi.fn(),
  updateAgent: vi.fn(async () => ({})),
  searchOfficialMarketplace: vi.fn(),
  installStorePlugin: vi.fn(async () => ({})),
}));
vi.mock('./apiClient', async (orig) => ({ ...(await orig<typeof import('./apiClient')>()), api }));

const { runAction } = await import('./appActions');

const project = { id: 'p1', name: 'shop' } as never;

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockClear());
});

test('a card goes by its exact title, and two with the same title are left alone', async () => {
  api.getTasks.mockResolvedValue({ tasks: [{ id: 't1', projectId: 'p1', title: 'Fix login' }, { id: 't2', projectId: 'p2', title: 'Fix login' }] });
  await runAction({ do: 'delete_task', project: 'shop', title: 'Fix login' }, [project]);
  expect(api.deleteTask).toHaveBeenCalledWith('t1');
  await expect(runAction({ do: 'delete_task', project: 'shop', title: 'Nope' }, [project])).rejects.toThrow('no card called');

  api.getTasks.mockResolvedValue({ tasks: [{ id: 't1', projectId: 'p1', title: 'Twin' }, { id: 't3', projectId: 'p1', title: 'twin' }] });
  api.deleteTask.mockClear();
  await expect(runAction({ do: 'delete_task', project: 'shop', title: 'Twin' }, [project])).rejects.toThrow('2 cards');
  expect(api.deleteTask).not.toHaveBeenCalled();
});


test('the chat installs what Kepler knows, and nothing that does nothing', async () => {
  const item = { kind: 'plugin', slug: 'docs', name: 'Docs', source: 'google', category: 'docs' };
  const install = (name: string): Promise<string> => runAction({ do: 'install', name }, []);
  api.searchOfficialMarketplace.mockResolvedValue({ items: [item, { ...item, name: 'Idea', notConnected: 'Missing: a server.' }] });
  await install('docs');
  expect(api.installStorePlugin).toHaveBeenCalledTimes(1);
  expect(api.searchOfficialMarketplace).toHaveBeenCalledWith({ q: 'docs', live: false });
  await expect(install('Idea')).rejects.toThrow('Missing: a server.');
  await expect(install('Unknown')).rejects.toThrow('Choose it in the Market');
  expect(api.installStorePlugin).toHaveBeenCalledTimes(1);
});

test('an agent gets what is named and keeps the rest, or nothing changes at all', async () => {
  api.getOrganisationAgents.mockResolvedValue({ agents: [{ id: 'a1', name: 'QA', assigned_skill_slugs: ['old'], assigned_plugin_ids: ['p0'], assigned_mcp_server_ids: [] }] });
  api.getGovernorSummary.mockResolvedValue({ skills: [{ slug: 'webapp-testing', name: 'Webapp Testing', trustStatus: 'approved' }, { slug: 'new', name: 'New', trustStatus: 'unreviewed' }] });
  api.getStorePlugins.mockResolvedValue({ plugins: [{ id: 'p0', name: 'Docs' }] });
  api.getStoreMcpServers.mockResolvedValue({ servers: [{ id: 's1', name: 'Memory' }] });
  await runAction({ do: 'equip_agent', agent: 'qa', give: ['webapp testing', 'memory'], take: ['Docs'] }, []);
  expect(api.updateAgent).toHaveBeenCalledWith('a1', { assignedSkillSlugs: ['old', 'webapp-testing'], assignedPluginIds: [], assignedMcpServerIds: ['s1'] });
  await expect(runAction({ do: 'equip_agent', agent: 'QA', give: ['Memory', 'New'], take: [] }, [])).rejects.toThrow('waits for your review');
  expect(api.updateAgent).toHaveBeenCalledTimes(1);
});
