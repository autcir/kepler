import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { N8nBlueprint } from './n8nAuthor';
import type { N8nDraft } from '../../shared/workflows';
import { isPreviewLoopback } from '../../shared/workspaceBrowser';

const authoringSchema = z.strictObject({
  projectId: z.string().min(1).max(100),
  baseUrl: z.string().url(),
  apiKeyEnv: z.string().regex(/^KEPLER_N8N_API_[A-Z0-9_]{1,64}$/),
  credentialId: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
  webhookTokenEnv: z.string().regex(/^KEPLER_N8N_TOKEN_[A-Z0-9_]{1,64}$/).optional(),
});

function configuration(projectId: string) {
  try {
    const entries = z.array(authoringSchema).max(100).parse(JSON.parse(process.env.KEPLER_N8N_AUTHORING || '[]'));
    const matches = entries.filter((entry) => entry.projectId === projectId);
    if (matches.length !== 1) return undefined;
    const entry = matches[0];
    const apiKey = process.env[entry.apiKeyEnv];
    const base = new URL(entry.baseUrl);
    if (!apiKey || base.username || base.password || base.search || base.hash ||
      !(base.protocol === 'https:' || (base.protocol === 'http:' && isPreviewLoopback(base)))) return undefined;
    return { base: base.href.replace(/\/$/, ''), apiKey, credentialId: entry.credentialId, webhookTokenEnv: entry.webhookTokenEnv };
  } catch {
    return undefined;
  }
}

export function canAuthorN8n(projectId: string) {
  return !!configuration(projectId);
}

type AuthoringConfig = NonNullable<ReturnType<typeof configuration>>;
const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);

async function n8nRequest(config: AuthoringConfig, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`${config.base}/api/v1${path}`, {
    method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'X-N8N-API-KEY': config.apiKey, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const reader = response.body?.getReader();
  if (!response.ok || !reader) {
    await reader?.cancel();
    throw new Error(`n8n refused the request (HTTP ${response.status}).`);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 64000) throw new Error('The n8n draft receipt exceeds 64 KB.');
      chunks.push(chunk.value);
    }
  } finally { await reader.cancel().catch(() => undefined); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function configurationForDraft(draft: { projectId: string; externalId: string; editorUrl: string }) {
  const config = configuration(draft.projectId);
  const externalId = identifier.parse(draft.externalId);
  if (!config || draft.editorUrl !== `${config.base}/workflow/${externalId}`) {
    throw new Error('The configured n8n instance changed.');
  }
  return { config, externalId };
}

export function managedN8nBinding(draft: N8nDraft) {
  if (!draft.publishedAt || !/^kepler-[a-f0-9-]{36}$/.test(draft.webhookPath)) return undefined;
  try {
    const { config } = configurationForDraft(draft);
    if (!config.webhookTokenEnv) return undefined;
    return {
      projectId: draft.projectId, key: `draft-${draft.id}`,
      url: `${config.base}/webhook/${draft.webhookPath}`,
      tokenEnv: config.webhookTokenEnv, label: draft.name,
    };
  } catch { return undefined; }
}

export async function startN8nDraftTest(draft: N8nDraft, input: unknown) {
  const { config, externalId } = configurationForDraft(draft);
  const state = z.object({ active: z.literal(false) }).parse(await n8nRequest(config, `/workflows/${externalId}`));
  if (state.active !== false) throw new Error('Tests require an inactive n8n draft.');
  const result = await n8nRequest(config, `/workflows/${externalId}/run`, {
    runData: {
      'Kepler input': [{
        startTime: Date.now(), executionTime: 0, executionIndex: 0, source: [],
        data: { main: [[{ json: { body: input } }]] },
      }],
    },
    destinationNode: { nodeName: 'JSON result', mode: 'inclusive' },
  });
  return z.object({ executionId: identifier }).parse(result);
}

export async function verifyN8nDraftTest(draft: { projectId: string; externalId: string; editorUrl: string }, executionId: string) {
  const { config, externalId } = configurationForDraft(draft);
  const execution = z.object({
    workflowId: identifier, status: z.literal('success'),
    workflowVersionId: identifier.nullish(),
    workflowData: z.object({ versionId: identifier.optional() }).optional(),
  }).parse(await n8nRequest(config, `/executions/${identifier.parse(executionId)}?includeData=true`));
  const current = z.object({ active: z.literal(false), versionId: identifier })
    .parse(await n8nRequest(config, `/workflows/${externalId}`));
  if (execution.workflowId !== externalId || (execution.workflowVersionId ?? execution.workflowData?.versionId) !== current.versionId) {
    throw new Error('The successful execution belongs to another workflow or version.');
  }
  return { executionId, versionId: current.versionId, checkedAt: new Date().toISOString() };
}

export async function publishN8nDraft(draft: { projectId: string; externalId: string; editorUrl: string }, versionId: string) {
  const { config, externalId } = configurationForDraft(draft);
  const reviewed = identifier.parse(versionId);
  const current = z.object({ active: z.boolean(), versionId: identifier, activeVersionId: identifier.nullish() })
    .parse(await n8nRequest(config, `/workflows/${externalId}`));
  if (current.active && current.activeVersionId === reviewed) return;
  if (current.active || current.versionId !== reviewed) throw new Error('The draft version changed after evaluation.');
  const result = z.object({ active: z.literal(true), activeVersionId: identifier }).parse(
    await n8nRequest(config, `/workflows/${externalId}/publish`, { versionId: reviewed }),
  );
  if (result.activeVersionId !== reviewed) throw new Error('Could not confirm publication of the reviewed version.');
}

export async function createN8nWebhookDraft(input: { projectId: string; projectKey: string; name: string; blueprint?: N8nBlueprint }) {
  const config = configuration(input.projectId);
  if (!config) throw new Error('n8n draft authoring has not been configured for this project.');
  const webhookPath = `kepler-${randomUUID()}`;
  const workflow = {
    name: `${input.projectKey} · ${input.name}`,
    nodes: [
      {
        id: randomUUID(), webhookId: randomUUID(), name: 'Kepler input',
        type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [240, 280],
        parameters: { httpMethod: 'POST', path: webhookPath, authentication: 'headerAuth', responseMode: 'responseNode', options: {} },
        credentials: { httpHeaderAuth: { id: config.credentialId } },
      },
      {
        id: randomUUID(), name: 'JSON result', type: 'n8n-nodes-base.respondToWebhook',
        typeVersion: 1.4, position: [input.blueprint ? 920 : 500, 280],
        parameters: { respondWith: 'json', responseBody: input.blueprint ? '={{ $json.body ?? $json }}' : '={{ $json.body }}', options: {} },
      },
    ],
    connections: { 'Kepler input': { main: [[{ node: 'JSON result', type: 'main', index: 0 }]] } },
    settings: { executionOrder: 'v1' },
  };
  if (input.blueprint) {
    const generated = input.blueprint.nodes.map((item, index) => {
      const base = { id: randomUUID(), name: item.name, position: [460 + (index % 2) * 230, 120 + Math.floor(index / 2) * 130] };
      if (item.type === 'noop') return { ...base, type: 'n8n-nodes-base.noOp', typeVersion: 1, parameters: {} };
      if (item.type === 'set') return {
        ...base, type: 'n8n-nodes-base.set', typeVersion: 3.4,
        parameters: {
          assignments: { assignments: Object.entries(item.fields).map(([name, value]) => ({
            id: randomUUID(), name, type: typeof value,
            value: typeof value === 'string' ? `={{ ${JSON.stringify(value)} }}` : value,
          })) },
          options: {},
        },
      };
      return {
        ...base, type: 'n8n-nodes-base.if', typeVersion: 2.2,
        parameters: {
          conditions: {
            options: { caseSensitive: true, typeValidation: 'strict', version: 2 },
            conditions: [{
              id: randomUUID(),
              leftValue: `={{ String(($json.body ?? $json)[${JSON.stringify(item.field)}] ?? "") }}`,
              rightValue: `={{ ${JSON.stringify(item.equals)} }}`,
              operator: { type: 'string', operation: 'equals' },
            }],
            combinator: 'and',
          },
          options: {},
        },
      };
    });
    const connections = new Map<string, { main: { node: string; type: string; index: number }[][] }>();
    for (const { from, to, output } of input.blueprint.edges) {
      const connection = connections.get(from) ?? { main: [[]] };
      (connection.main[output] ??= []).push({ node: to, type: 'main', index: 0 });
      connections.set(from, connection);
    }
    Object.assign(workflow, {
      nodes: [...workflow.nodes, ...generated],
      connections: Object.fromEntries(connections),
    });
  }
  const result = await n8nRequest(config, '/workflows', workflow);
  const created = z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/), active: z.literal(false) })
    .parse(result);
  return { id: created.id, editorUrl: `${config.base}/workflow/${created.id}`, webhookPath };
}
