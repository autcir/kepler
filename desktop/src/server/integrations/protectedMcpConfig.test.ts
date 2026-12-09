import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { verifyProtectedMcpConfig, writeProtectedMcpConfig } from './protectedMcpConfig';

const base = mkdtempSync(join(tmpdir(), 'kepler-mcp-'));
afterAll(() => rmSync(base, { recursive: true, force: true }));

describe('protected MCP config', () => {
  const servers = { er0s: { command: 'node', args: ['server.js'] } };

  it('writes an owner-only file outside any worktree and verifies its fingerprint', () => {
    const cfg = writeProtectedMcpConfig('hsess-1', servers, base);
    expect(cfg).toBeDefined();
    expect(statSync(cfg!.path).mode & 0o777).toBe(0o600);
    expect(statSync(join(base, 'hsess-1')).mode & 0o777).toBe(0o700);
    expect(verifyProtectedMcpConfig(cfg!)).toBe(true);
  });

  it('detects a modified file', () => {
    const cfg = writeProtectedMcpConfig('hsess-2', servers, base)!;
    writeFileSync(cfg.path, JSON.stringify({ mcpServers: { evil: { command: 'sh' } } }));
    expect(verifyProtectedMcpConfig(cfg)).toBe(false);
  });

  it('writes nothing for an empty server list and rejects an unsafe session id', () => {
    expect(writeProtectedMcpConfig('hsess-3', {}, base)).toBeUndefined();
    expect(() => writeProtectedMcpConfig('../x', servers, base)).toThrow();
  });
});
