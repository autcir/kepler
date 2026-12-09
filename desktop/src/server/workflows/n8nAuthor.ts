import { z } from 'zod';
import { isPreviewLoopback } from '../../shared/workspaceBrowser';

const name = z.string().regex(/^[A-Za-z][A-Za-z0-9 _-]{0,59}$/);
const field = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,59}$/);
const literal = z.string().max(500).refine((value) => !value.includes('{{') && !value.includes('}}'));
const node = z.discriminatedUnion('type', [
  z.strictObject({ name, type: z.literal('noop') }),
  z.strictObject({ name, type: z.literal('set'), fields: z.record(field, z.union([literal, z.number(), z.boolean()])).refine((fields) => Object.keys(fields).length >= 1 && Object.keys(fields).length <= 16) }),
  z.strictObject({ name, type: z.literal('branch'), field, equals: literal }),
]);
const blueprint = z.strictObject({
  nodes: z.array(node).min(1).max(24),
  edges: z.array(z.strictObject({ from: name, to: name, output: z.number().int().min(0).max(1) })).min(2).max(80),
});

const input = 'Kepler input';
const output = 'JSON result';

export function parseN8nBlueprint(value: unknown) {
  const graph = blueprint.parse(value);
  const names = new Map(graph.nodes.map((item) => [item.name, item]));
  if (names.size !== graph.nodes.length || names.has(input) || names.has(output)) throw new Error('Node names must be unique.');
  const known = new Set([input, output, ...names.keys()]);
  const outgoing = new Map<string, typeof graph.edges>();
  const connections = new Set<string>();
  for (const edge of graph.edges) {
    const key = JSON.stringify(edge);
    if (!known.has(edge.from) || !known.has(edge.to) || edge.from === output || edge.to === input ||
      (edge.output === 1 && names.get(edge.from)?.type !== 'branch') || connections.has(key)) {
      throw new Error('The graph contains an invalid connection.');
    }
    connections.add(key);
    outgoing.set(edge.from, [...(outgoing.get(edge.from) ?? []), edge]);
  }

  const visited = new Set<string>();
  const visiting = new Set<string>();
  function visit(current: string) {
    if (visited.has(current)) return;
    if (visiting.has(current)) throw new Error('The draft contains a cycle.');
    visiting.add(current);
    const edges = outgoing.get(current) ?? [];
    if (current !== output && !edges.length) throw new Error('Every path must reach JSON result.');
    if (names.get(current)?.type === 'branch' && ![0, 1].every((index) => edges.some((edge) => edge.output === index))) {
      throw new Error('Connect both branch outputs.');
    }
    for (const edge of edges) visit(edge.to);
    visiting.delete(current);
    visited.add(current);
  }
  visit(input);
  if (visited.size !== known.size) throw new Error('Every node must be reachable from Kepler input.');
  return graph;
}

export type N8nBlueprint = ReturnType<typeof parseN8nBlueprint>;

function modelConfig() {
  const rawUrl = process.env.KEPLER_N8N_MODEL_URL;
  const model = process.env.KEPLER_N8N_MODEL;
  if (!rawUrl || !model) return undefined;
  try {
    const url = new URL(rawUrl);
    if (url.username || url.password || url.search || url.hash ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && isPreviewLoopback(url)))) return undefined;
    return { endpoint: `${url.href.replace(/\/$/, '')}/chat/completions`, model };
  } catch { return undefined; }
}

export function canGenerateN8nBlueprint() {
  return !!modelConfig();
}

export async function generateN8nBlueprint(brief: string): Promise<N8nBlueprint> {
  const config = modelConfig();
  if (!config) throw new Error('The workflow authoring model is unavailable.');
  const key = process.env.KEPLER_N8N_MODEL_KEY;
  const response = await fetch(config.endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({
      model: config.model, max_tokens: 3000, response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Design an n8n webhook graph. Return only JSON {nodes,edges}. Allowed nodes: {name,type:"noop"}, {name,type:"set",fields:{key:literalStringOrNumberOrBoolean}}, {name,type:"branch",field,equals:string}. Branch compares a root field (or the same field inside a webhook body). Edges use {from,to,output}, output 0 means default/true and output 1 means false. Kepler input and JSON result are implicit endpoints. Connect every path to JSON result, no cycles, max 24 nodes. Never invent credentials or tools. If the task requires unavailable capabilities, return {}.' },
        { role: 'user', content: brief },
      ],
    }),
  });
  const reader = response.body?.getReader();
  if (!response.ok || !reader) {
    await reader?.cancel();
    throw new Error('The model could not generate a graph.');
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 48_000) throw new Error('The model response exceeds 48 KB.');
      chunks.push(chunk.value);
    }
  } finally { await reader.cancel().catch(() => undefined); }
  const result = z.object({ choices: z.tuple([z.object({ message: z.object({ content: z.string() }) })]).rest(z.unknown()) })
    .parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  return parseN8nBlueprint(JSON.parse(result.choices[0].message.content));
}
