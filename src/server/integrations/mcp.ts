import { redactSecrets } from '../security';
import { safeFetchWithRetry, type SafeFetchResult } from './httpClient';

type RpcReply = { id?: number; result?: { protocolVersion?: string; tools?: unknown[] }; error?: { message?: string } };

function responseFor(response: SafeFetchResult, id: number): RpcReply | undefined {
  const text = response.text;
  if (!text) return undefined;
  const messages = response.headers?.get('content-type')?.includes('text/event-stream')
    ? text.split(/\r?\n\r?\n/).map((event) => event.split(/\r?\n/).filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart()).join('\n'))
    : [text];
  for (const message of messages) {
    try {
      const reply = JSON.parse(message) as RpcReply | null;
      if (reply?.id === id) return reply;
    } catch { /* Ignore incomplete SSE events and keep looking for the response. */ }
  }
  return undefined;
}

export async function probeMcpServer(
  endpointUrl: string | undefined,
  token: string | null,
): Promise<{ ok: boolean; latencyMs: number; tools?: string[]; error?: string }> {
  if (!endpointUrl) return { ok: false, latencyMs: 0, error: 'MCP server endpoint URL is not configured' };
  const started = Date.now();
  const version = '2025-11-25';
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (token) headers.Authorization = `Bearer ${token}`;
  function post(method: string, params: object, id?: number) {
    return safeFetchWithRetry(endpointUrl!.trim(), {
      method: 'POST', headers, maxRetries: 0, timeoutMs: 7000,
      body: JSON.stringify({ jsonrpc: '2.0', method, id, params }),
    });
  }
  function failed(method: string, response: SafeFetchResult, reply?: RpcReply) {
    return {
      ok: false, latencyMs: Date.now() - started,
      error: redactSecrets(reply?.error?.message || response.error ||
        (response.ok ? `MCP ${method} returned an invalid response.` : `MCP ${method} returned HTTP ${response.status}.`)),
    } as const;
  }
  function toolNames(reply: RpcReply | undefined): string[] | undefined {
    if (!Array.isArray(reply?.result?.tools)) return undefined;
    const tools = reply.result.tools.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const { name } = item as { name?: unknown };
      return typeof name === 'string' ? [name.slice(0, 160)] : [];
    });
    return [...new Set(tools)].slice(0, 100);
  }

  const modernVersion = '2026-07-28';
  const modern = await safeFetchWithRetry(endpointUrl.trim(), {
    method: 'POST', maxRetries: 0, timeoutMs: 7000,
    headers: { ...headers, 'MCP-Protocol-Version': modernVersion, 'Mcp-Method': 'tools/list' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/list', id: 3,
      params: { _meta: { 'io.modelcontextprotocol/protocolVersion': modernVersion, 'io.modelcontextprotocol/clientCapabilities': {} } } }),
  });
  const modernTools = modern.ok ? toolNames(responseFor(modern, 3)) : undefined;
  if (modernTools) return { ok: true, latencyMs: Date.now() - started, tools: modernTools };

  const init = await post('initialize', { protocolVersion: version, capabilities: {}, clientInfo: { name: 'KEPLER', version: '0.1' } }, 1);
  const initReply = responseFor(init, 1);
  const negotiated = initReply?.result?.protocolVersion;
  if (!init.ok || !negotiated || !['2025-11-25', '2025-06-18', '2025-03-26'].includes(negotiated)) return failed('initialize', init, initReply);
  headers['MCP-Protocol-Version'] = negotiated;
  const sessionId = init.headers?.get('mcp-session-id');
  if (sessionId) headers['MCP-Session-Id'] = sessionId;
  try {
    const initialized = await post('notifications/initialized', {});
    if (!initialized.ok) return failed('notifications/initialized', initialized);
    const list = await post('tools/list', {}, 2);
    const listReply = responseFor(list, 2);
    const tools = toolNames(listReply);
    if (!list.ok || !tools) return failed('tools/list', list, listReply);
    return { ok: true, latencyMs: Date.now() - started, tools };
  } finally {
    if (sessionId) await safeFetchWithRetry(endpointUrl.trim(), { method: 'DELETE', headers, maxRetries: 0, timeoutMs: 2000 });
  }
}
