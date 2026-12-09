import { describe, expect, it } from 'vitest';
import { nameFromUrl, parseMcpConfig } from './mcpConfig';

describe('a pasted mcp.json', () => {
  it('reads Cursor’s mcpServers, VS Code’s servers, a bare map and a single entry', () => {
    expect(parseMcpConfig('{"mcpServers": {"docs": {"url": "https://docs.example.com/mcp", "headers": {"Authorization": "Bearer abc"}}}}')).toEqual({ servers: [{ name: 'docs', url: 'https://docs.example.com/mcp', token: 'abc' }], skipped: [] });
    expect(parseMcpConfig('{"servers": {"t": {"type": "http", "url": "https://t.example.com/mcp"}}}').servers).toEqual([{ name: 't', url: 'https://t.example.com/mcp', token: '' }]);
    expect(parseMcpConfig('{"a": {"serverUrl": "https://a.example.com/mcp"}, "b": {"httpUrl": "https://b.example.com/mcp"}}').servers.map((s) => s.url)).toEqual(['https://a.example.com/mcp', 'https://b.example.com/mcp']);
    expect(parseMcpConfig('{"url": "https://mcp.example.com/mcp"}').servers).toEqual([{ name: 'Example', url: 'https://mcp.example.com/mcp', token: '' }]);
  });

  it('skips what yoji can’t call, with the reason, and keeps the rest', () => {
    const cfg = parseMcpConfig(JSON.stringify({ mcpServers: {
      ok: { url: 'https://ok.example.com/mcp' },
      local: { command: 'npx', args: ['-y', 'x'] },
      old: { type: 'sse', url: 'https://old.example.com/sse' },
      key: { url: 'https://key.example.com/mcp', headers: { 'X-API-Key': 'k' } },
      env: { url: 'https://env.example.com/mcp', headers: { Authorization: 'Bearer ${env:TOKEN}' } },
      oauth: { url: 'https://o.example.com/mcp', auth: { CLIENT_ID: 'c' } },
      none: { type: 'http' },
    } }));
    expect(cfg.servers.map((s) => s.name)).toEqual(['ok']);
    expect(cfg.skipped).toEqual([
      { name: 'local', why: 'is a local (stdio) server; yoji only calls remote servers' },
      { name: 'old', why: 'uses the older SSE transport; use its streamable HTTP URL (often ending in /mcp)' },
      { name: 'key', why: 'sends a X-API-Key header; yoji only sends a Bearer token' },
      { name: 'env', why: 'uses a ${…} placeholder; paste the real value' },
      { name: 'oauth', why: 'uses OAuth, which yoji doesn’t support yet; use a token instead' },
      { name: 'none', why: 'has no url' },
    ]);
  });

  it('refuses text that isn’t a config', () => {
    expect(() => parseMcpConfig('https://example.com/mcp')).toThrow('That isn’t JSON');
    expect(() => parseMcpConfig('[]')).toThrow('Paste an mcp.json config');
    expect(() => parseMcpConfig('{"mcpServers": {}}')).toThrow('That config lists no servers');
  });

  it('names a server from its host', () => {
    expect(nameFromUrl('https://www.docs.example.com/mcp')).toBe('Docs');
    expect(nameFromUrl('not a url')).toBe('');
  });
});
