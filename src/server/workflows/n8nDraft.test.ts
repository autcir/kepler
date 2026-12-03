import { createServer } from 'node:http';
import { afterEach, expect, it, vi } from 'vitest';
import { canAuthorN8n, createN8nWebhookDraft } from './n8nDraft';

afterEach(() => vi.unstubAllEnvs());

it('creates an inactive authenticated webhook draft using only server configuration', async () => {
  let payload: unknown;
  let receivedKey: string | string[] | undefined;
  const server = createServer(async (request, response) => {
    receivedKey = request.headers['x-n8n-api-key'];
    let body = '';
    for await (const chunk of request) body += chunk;
    payload = JSON.parse(body);
    response.writeHead(request.url === '/api/v1/workflows' ? 201 : 404);
    response.end(JSON.stringify({ id: 'draft-id', active: false }));
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test listener not available');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  vi.stubEnv('KEPLER_N8N_API_TEST', 'local-fixture');
  vi.stubEnv('KEPLER_N8N_AUTHORING', JSON.stringify([{
    projectId: 'project-one', baseUrl, apiKeyEnv: 'KEPLER_N8N_API_TEST', credentialId: 'kepler-header',
  }]));

  try {
    expect(canAuthorN8n('project-two')).toBe(false);
    const draft = await createN8nWebhookDraft({ projectId: 'project-one', projectKey: 'P1', name: 'JSON echo' });
    expect(draft).toMatchObject({ id: 'draft-id', editorUrl: baseUrl + '/workflow/draft-id' });
    expect(receivedKey).toBe('local-fixture');
    expect(payload).toMatchObject({
      name: 'P1 · JSON echo',
      nodes: [
        { parameters: { path: draft.webhookPath, authentication: 'headerAuth' }, credentials: { httpHeaderAuth: { id: 'kepler-header' } } },
        { parameters: { responseBody: '={{ $json.body }}' } },
      ],
    });
    expect(payload).not.toHaveProperty('active');
  } finally { await new Promise<void>((closed) => server.close(() => closed())); }
});

it('verifies a successful execution and activates only its exact n8n version', async () => {
  const { verifyN8nDraftTest, publishN8nDraft } = await import('./n8nDraft');
  const current = { active: false, versionId: 'v1', activeVersionId: null as string | null };
  let activations = 0;
  const server = createServer(async (request, response) => {
    response.setHeader('Content-Type', 'application/json');
    if (request.url === '/api/v1/executions/execution-1?includeData=true') {
      return response.end(JSON.stringify({ workflowId: 'draft-id', status: 'success', workflowVersionId: 'v1' }));
    }
    if (request.url === '/api/v1/workflows/draft-id/publish') {
      let body = '';
      for await (const chunk of request) body += chunk;
      activations++;
      current.active = true;
      current.activeVersionId = JSON.parse(body).versionId;
      return response.end(JSON.stringify(current));
    }
    if (request.url === '/api/v1/workflows/draft-id') return response.end(JSON.stringify(current));
    response.writeHead(404);
    response.end('{}');
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test listener not available');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  vi.stubEnv('KEPLER_N8N_API_TEST', 'local-fixture');
  vi.stubEnv('KEPLER_N8N_AUTHORING', JSON.stringify([{
    projectId: 'project-one', baseUrl, apiKeyEnv: 'KEPLER_N8N_API_TEST', credentialId: 'kepler-header',
  }]));

  try {
    const draft = { projectId: 'project-one', externalId: 'draft-id', editorUrl: baseUrl + '/workflow/draft-id' };
    const accepted = await verifyN8nDraftTest(draft, 'execution-1');
    expect(accepted.versionId).toBe('v1');
    current.versionId = 'v2';
    await expect(publishN8nDraft(draft, accepted.versionId)).rejects.toThrow('changed after evaluation');
    expect(activations).toBe(0);
    current.versionId = 'v1';
    await publishN8nDraft(draft, accepted.versionId);
    await publishN8nDraft(draft, accepted.versionId);
    expect(activations).toBe(1);
    expect(current.activeVersionId).toBe('v1');
  } finally { await new Promise<void>((closed) => server.close(() => closed())); }
});
