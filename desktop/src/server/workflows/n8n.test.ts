import { createServer } from 'node:http';
import { afterEach, expect, it, vi } from 'vitest';
import { invokeN8n, projectN8nBindings } from './n8n';

afterEach(() => vi.unstubAllEnvs());

it('scopes webhook names by project and separates test and production calls', async () => {
  const requests: { path?: string; authorization?: string; key?: string | string[] }[] = [];
  const server = createServer((request, response) => {
    requests.push({ path: request.url, authorization: request.headers.authorization, key: request.headers['idempotency-key'] });
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ value: false }));
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test listener not available');
  const base = `http://127.0.0.1:${address.port}`;
  vi.stubEnv('KEPLER_N8N_TOKEN_TEST', 'local-fixture');
  vi.stubEnv('KEPLER_N8N_WEBHOOKS', JSON.stringify([{
    projectId: 'project-one', key: 'qa', url: base + '/webhook/qa', testUrl: base + '/webhook-test/qa',
    tokenEnv: 'KEPLER_N8N_TOKEN_TEST',
  }]));

  try {
    expect(projectN8nBindings('project-one')).toEqual([{ key: 'qa', testAvailable: true }]);
    expect(projectN8nBindings('project-two')).toEqual([]);
    const input = { projectId: 'project-one', key: 'qa', data: null, test: true, executionKey: 'run:node' };
    await expect(invokeN8n({ ...input, projectId: 'project-two' })).rejects.toThrow('configured for this project');
    await expect(invokeN8n(input)).resolves.toEqual({ value: false });
    await expect(invokeN8n({ ...input, test: false })).resolves.toEqual({ value: false });
    expect(requests).toEqual([
      { path: '/webhook-test/qa', authorization: 'Bearer local-fixture', key: 'run:node' },
      { path: '/webhook/qa', authorization: 'Bearer local-fixture', key: 'run:node' },
    ]);
  } finally { await new Promise<void>((closed) => server.close(() => closed())); }
});
