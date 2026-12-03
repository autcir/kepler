// What the Add MCP server form reads from a pasted mcp.json-style config (Cursor's `mcpServers`, VS Code's `servers`, a
// bare name-to-entry map, or one entry): each remote server's name, URL and Bearer token. yoji calls servers from your
// Convex deployment over streamable HTTP, so a local (stdio) entry, an SSE entry, a header other than a Bearer
// Authorization, or a ${…} placeholder is skipped with the reason, never guessed at.

export interface RemoteServer { name: string; url: string; token: string }
export interface McpConfig { servers: RemoteServer[]; skipped: { name: string; why: string }[] }

type Entry = Record<string, unknown>;
const isObj = (v: unknown): v is Entry => !!v && typeof v === 'object' && !Array.isArray(v);
const ENTRY_KEYS = ['url', 'serverUrl', 'httpUrl', 'command', 'type'];
const isEntry = (v: unknown): v is Entry => isObj(v) && ENTRY_KEYS.some((k) => k in v);

/** A server's name from its URL when the config gives none: `docs.example.com` reads Docs. */
export function nameFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^(www|mcp|api)\./, '');
    const word = host.split('.')[0] ?? '';
    return word ? word[0]!.toUpperCase() + word.slice(1) : host;
  } catch {
    return '';
  }
}

function entry(name: string, e: Entry): RemoteServer | { why: string } {
  if (typeof e.command === 'string' || e.type === 'stdio') return { why: 'is a local (stdio) server; yoji only calls remote servers' };
  const url = [e.url, e.serverUrl, e.httpUrl].find((x): x is string => typeof x === 'string' && !!x.trim())?.trim();
  if (!url) return { why: 'has no url' };
  if (e.type === 'sse') return { why: 'uses the older SSE transport; use its streamable HTTP URL (often ending in /mcp)' };
  if (/\$\{[^}]*\}/.test(JSON.stringify(e))) return { why: 'uses a ${…} placeholder; paste the real value' };
  let token = '';
  if (e.headers !== undefined) {
    if (!isObj(e.headers)) return { why: 'has headers yoji can’t read' };
    for (const [k, v] of Object.entries(e.headers)) {
      const bearer = k.toLowerCase() === 'authorization' && typeof v === 'string' ? /^Bearer\s+(\S+)$/i.exec(v.trim()) : null;
      if (!bearer) return { why: `sends a ${k} header; yoji only sends a Bearer token` };
      token = bearer[1]!;
    }
  }
  if (e.auth !== undefined) return { why: 'uses OAuth, which yoji doesn’t support yet; use a token instead' };
  return { name: name.trim() || nameFromUrl(url), url, token };
}

/** The remote servers in a pasted config, and the entries it skipped with why. Throws on text that isn't a config. */
export function parseMcpConfig(text: string): McpConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('That isn’t JSON. Paste an mcp.json config, like {"mcpServers": {"docs": {"url": "https://example.com/mcp"}}}');
  }
  if (!isObj(raw)) throw new Error('Paste an mcp.json config: an object of servers');
  const map = isObj(raw.mcpServers) ? raw.mcpServers : isObj(raw.servers) ? raw.servers : isEntry(raw) ? { '': raw } : raw;
  const out: McpConfig = { servers: [], skipped: [] };
  for (const [name, e] of Object.entries(map)) {
    if (!isObj(e)) {
      out.skipped.push({ name, why: 'isn’t a server entry' });
      continue;
    }
    const r = entry(name, e);
    if ('why' in r) out.skipped.push({ name: name || 'The server', why: r.why });
    else out.servers.push(r);
  }
  if (!out.servers.length && !out.skipped.length) throw new Error('That config lists no servers');
  return out;
}
