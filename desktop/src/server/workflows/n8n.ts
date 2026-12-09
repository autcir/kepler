import { z } from 'zod';
import type { N8nDraft, WorkflowValue } from '../../shared/workflows';
import { managedN8nBinding } from './n8nDraft';
import { isPreviewLoopback } from '../../shared/workspaceBrowser';

const bindingSchema = z.strictObject({
  projectId: z.string().min(1).max(100),
  key: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  url: z.string().url(),
  testUrl: z.string().url().optional(),
  tokenEnv: z.string().regex(/^KEPLER_N8N_TOKEN_[A-Z0-9_]{1,64}$/),
});

type Binding = z.infer<typeof bindingSchema> & { label?: string };
function bindings(drafts: N8nDraft[] = []): Binding[] {
  const managed = drafts.map(managedN8nBinding).filter((entry) => entry !== undefined);
  try {
    return [...managed, ...z.array(bindingSchema).max(200).parse(JSON.parse(process.env.KEPLER_N8N_WEBHOOKS || '[]'))];
  } catch {
    return managed;
  }
}

export function projectN8nBindings(projectId: string, drafts?: N8nDraft[]) {
  return bindings(drafts).filter((entry) => entry.projectId === projectId)
    .map(({ key, testUrl, label }) => ({ key, label, testAvailable: Boolean(testUrl) }));
}

export async function invokeN8n(input: {
  projectId: string;
  key: string;
  data: WorkflowValue;
  test: boolean;
  executionKey: string;
  drafts?: N8nDraft[];
}): Promise<WorkflowValue> {
  const matching = bindings(input.drafts).filter((entry) => entry.projectId === input.projectId && entry.key === input.key);
  if (matching.length !== 1) throw new Error('Select one n8n workflow configured for this project.');
  const binding = matching[0];
  const address = input.test ? binding.testUrl : binding.url;
  if (!address) throw new Error('This n8n workflow has no test webhook configured.');
  const url = new URL(address);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && isPreviewLoopback(url))) ||
      url.username || url.password || url.search || url.hash) {
    throw new Error('The configured n8n webhook address is invalid.');
  }
  if (input.test && url.href === new URL(binding.url).href) {
    throw new Error('Configure a separate n8n test endpoint.');
  }
  const token = process.env[binding.tokenEnv];
  if (!token) throw new Error('The configured n8n webhook credential is unavailable.');
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': input.executionKey,
    },
    body: JSON.stringify(input.data),
  });
  const reader = response.body?.getReader();
  if (!response.ok || !reader) {
    await reader?.cancel();
    throw new Error(`The n8n webhook returned HTTP ${response.status}.`);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 64000) throw new Error('The n8n response exceeds 64 KB.');
      chunks.push(chunk.value);
    }
  } finally { await reader.cancel().catch(() => undefined); }
  return z.json().parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}
