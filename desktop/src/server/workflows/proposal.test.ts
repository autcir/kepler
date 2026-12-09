import { afterEach, expect, it, vi } from 'vitest';
import { orderGraph } from './engine';
import { proposeN8nWorkflow } from './proposal';

afterEach(() => vi.unstubAllEnvs());

it('builds a validated draft for an authorized n8n binding and proposes a schedule without enabling it', () => {
  vi.stubEnv('KEPLER_N8N_WEBHOOKS', JSON.stringify([{
    projectId: 'project-demo', key: 'qa-check', url: 'https://n8n.example.test/webhook/qa',
    testUrl: 'https://n8n.example.test/webhook-test/qa', tokenEnv: 'KEPLER_N8N_TOKEN_TEST',
  }]));
  const result = proposeN8nWorkflow('project-demo', 'Esegui qa-check ogni 2 ore');
  expect(result).toMatchObject({ name: 'n8n · qa-check', intervalMinutes: 120, testAvailable: true });
  expect(orderGraph(result.graph, true).map((node) => node.type)).toEqual(['manual', 'n8n-workflow', 'output']);
  expect(() => proposeN8nWorkflow('other-project', 'Run qa-check')).toThrow('no approved');
  expect(() => proposeN8nWorkflow('project-demo', 'Run qa-check-other')).toThrow('exactly one');
});
