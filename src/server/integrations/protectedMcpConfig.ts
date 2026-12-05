import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export interface ProtectedMcpConfig {
  path: string;
  sha256: string;
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

function digest(text: string | Buffer): string {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * Writes the MCP servers an agent may use to a file Kepler owns, outside the mission worktree
 * (`~/.vdo/mcp/<session>/mcp.json`, owner-only), so the agent cannot edit what it is launched with.
 * Returns undefined when there is nothing to configure.
 */
export function writeProtectedMcpConfig(
  sessionId: string,
  servers: Record<string, Record<string, unknown>>,
  baseDir = join(homedir(), '.vdo', 'mcp'),
): ProtectedMcpConfig | undefined {
  if (!SAFE_ID.test(sessionId)) throw new Error('Invalid session id for the MCP config.');
  if (Object.keys(servers).length === 0) return undefined;
  const dir = join(baseDir, sessionId);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
  const path = join(dir, 'mcp.json');
  const payload = JSON.stringify({ mcpServers: servers }, null, 2);
  writeFileSync(path, payload, { encoding: 'utf8', mode: 0o600 });
  chmodSync(path, 0o600);
  return { path, sha256: digest(payload) };
}

/** Deletes the per-session MCP folder once the pane that read it has finished. */
export function removeProtectedMcpConfig(sessionId: string, baseDir = join(homedir(), '.vdo', 'mcp')): boolean {
  if (!SAFE_ID.test(sessionId)) throw new Error('Invalid session id for the MCP config.');
  rmSync(join(baseDir, sessionId), { recursive: true, force: true });
  return true;
}

/** True only when the file on disk is byte-identical to what Kepler wrote. */
export function verifyProtectedMcpConfig(config: ProtectedMcpConfig): boolean {
  try {
    return digest(readFileSync(config.path)) === config.sha256;
  } catch {
    return false;
  }
}
