import { createHash } from 'node:crypto';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { redactSecrets } from '../security';

const ALLOWED_STDIO_EXECUTABLES = new Set(['npx', 'node', 'uvx', 'python3', 'docker']);
const SAFE_ENV_VAR_NAME = /^[A-Z][A-Z0-9_]{1,63}$/;
const UNSAFE_ARG_METACHARS = /[;&|`$<>\\\r\n\0]/;

const MAX_POOLED_SERVERS = 8;
const IDLE_TTL_MS = 5 * 60_000;

export interface ParsedStdioCommand {
  ok: boolean;
  executable?: string;
  args?: string[];
  error?: string;
}

/**
 * Safely parses a stdio MCP command string into argv tokens without invoking a shell.
 * Only allowlisted executables (`npx`, `node`, `uvx`, `python3`, `docker`) are permitted.
 */
export function parseSafeStdioCommand(command: string): ParsedStdioCommand {
  const trimmed = command.trim();
  if (!trimmed) return { ok: false, error: 'Stdio MCP command is empty.' };
  if (UNSAFE_ARG_METACHARS.test(trimmed)) {
    return { ok: false, error: 'Stdio MCP command contains disallowed shell metacharacters.' };
  }

  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (quote) return { ok: false, error: 'Unclosed quote in stdio MCP command.' };
  if (current) tokens.push(current);

  if (tokens.length === 0) return { ok: false, error: 'Stdio MCP command has no executable.' };
  const [executable, ...args] = tokens;
  if (!ALLOWED_STDIO_EXECUTABLES.has(executable)) {
    return {
      ok: false,
      error: `Executable "${executable}" is not in the safe MCP stdio allowlist (${Array.from(ALLOWED_STDIO_EXECUTABLES).join(', ')}).`,
    };
  }
  return { ok: true, executable, args };
}

function buildSanitizedEnv(options?: { secret?: string | null; secretEnvVar?: string }): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: process.env.HOME || '/tmp',
    NODE_ENV: process.env.NODE_ENV || 'production',
    NO_COLOR: '1',
  };
  if (process.env.XDG_CACHE_HOME) env.XDG_CACHE_HOME = process.env.XDG_CACHE_HOME;
  if (process.env.npm_config_cache) env.npm_config_cache = process.env.npm_config_cache;
  if (options?.secret) {
    const envVar =
      options.secretEnvVar && SAFE_ENV_VAR_NAME.test(options.secretEnvVar)
        ? options.secretEnvVar
        : 'MCP_API_KEY';
    env[envVar] = options.secret;
  }
  return env;
}

interface JsonRpcResponse {
  id?: number | string;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string };
}

interface PendingRpc {
  resolve: (resp: JsonRpcResponse) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

class PooledStdioConnection {
  readonly poolKey: string;
  readonly command: string;
  readonly child: ChildProcessWithoutNullStreams;
  private nextId = 1;
  private pending = new Map<number, PendingRpc>();
  private stdoutBuf = '';
  private stderrBuf = '';
  private closed = false;
  private initPromise: Promise<void> | null = null;
  lastUsedAt = Date.now();
  callCount = 0;
  cachedTools: string[] = [];

  constructor(
    poolKey: string,
    command: string,
    executable: string,
    args: string[],
    options?: { secret?: string | null; secretEnvVar?: string; cwd?: string },
    private readonly onClose?: (key: string) => void,
  ) {
    this.poolKey = poolKey;
    this.command = command;
    this.child = spawn(executable, args, {
      cwd: options?.cwd || process.cwd(),
      env: buildSanitizedEnv(options),
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this.child.stderr.on('data', (chunk: Buffer) => {
      this.stderrBuf += chunk.toString('utf8');
      if (this.stderrBuf.length > 4000) this.stderrBuf = this.stderrBuf.slice(-4000);
    });

    this.child.stdout.on('data', (chunk: Buffer) => {
      this.stdoutBuf += chunk.toString('utf8');
      const lines = this.stdoutBuf.split(/\r?\n/);
      this.stdoutBuf = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('{')) continue;
        try {
          const msg = JSON.parse(line) as JsonRpcResponse;
          if (typeof msg.id === 'number') {
            const waiter = this.pending.get(msg.id);
            if (waiter) {
              clearTimeout(waiter.timer);
              this.pending.delete(msg.id);
              waiter.resolve(msg);
            }
          }
        } catch {
          // Ignore non-JSON stdout lines
        }
      }
    });

    this.child.on('error', (err: NodeJS.ErrnoException) => {
      const msg =
        err.code === 'ENOENT'
          ? `Binary "${executable}" is not installed on this host.`
          : redactSecrets(err.message);
      this.teardown(new Error(msg));
    });

    this.child.on('exit', (code) => {
      this.teardown(
        new Error(
          `MCP stdio process exited (code=${code ?? 'unknown'})${this.stderrBuf ? `: ${redactSecrets(this.stderrBuf.slice(0, 240))}` : ''}`,
        ),
      );
    });
  }

  isAlive(): boolean {
    return !this.closed && !this.child.killed && this.child.exitCode === null;
  }

  async ensureInitialized(timeoutMs: number): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        const resp = await this.sendRequest(
          'initialize',
          {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'kepler-command-center', version: '1.0.0' },
          },
          timeoutMs,
        );
        if (resp.error) {
          throw new Error(resp.error.message || 'MCP stdio initialize failed.');
        }
        try {
          this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} })}\n`);
        } catch {
          // Ignore notification write errors
        }
      })().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  sendRequest(method: string, params: Record<string, unknown>, timeoutMs: number): Promise<JsonRpcResponse> {
    if (!this.isAlive()) {
      return Promise.reject(new Error('MCP stdio process is not running.'));
    }
    this.lastUsedAt = Date.now();
    this.callCount += 1;
    const id = this.nextId++;
    const boundedTimeout = Math.max(1500, Math.min(25_000, timeoutMs));

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new Error(
            `MCP stdio request "${method}" timed out after ${boundedTimeout}ms${this.stderrBuf ? `: ${redactSecrets(this.stderrBuf.slice(0, 240))}` : ''}`,
          ),
        );
      }, boundedTimeout);

      this.pending.set(id, { resolve, reject, timer });
      try {
        this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error('Failed to write to MCP stdio pipe'));
      }
    });
  }

  teardown(reason?: Error): void {
    if (this.closed) return;
    this.closed = true;
    const err = reason ?? new Error('MCP stdio connection closed.');
    for (const waiter of this.pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(err);
    }
    this.pending.clear();
    try {
      this.child.kill('SIGTERM');
    } catch {
      // Ignore teardown errors
    }
    this.onClose?.(this.poolKey);
  }
}

export class McpStdioConnectionPool {
  private readonly connections = new Map<string, PooledStdioConnection>();
  private reaperTimer: ReturnType<typeof setInterval> | null = null;

  private ensureReaper(): void {
    if (this.reaperTimer) return;
    this.reaperTimer = setInterval(() => {
      const now = Date.now();
      for (const [key, conn] of this.connections.entries()) {
        if (!conn.isAlive() || now - conn.lastUsedAt > IDLE_TTL_MS) {
          conn.teardown();
          this.connections.delete(key);
        }
      }
    }, 30_000);
    this.reaperTimer.unref?.();
  }

  private computeKey(command: string, options?: { secret?: string | null; secretEnvVar?: string; cwd?: string }): string {
    const secretDigest = options?.secret
      ? createHash('sha256').update(`${options.secretEnvVar || 'MCP_API_KEY'}:${options.secret}`).digest('hex').slice(0, 12)
      : 'nosecret';
    return `${command.trim()}::${options?.cwd || process.cwd()}::${secretDigest}`;
  }

  getOrSpawn(
    command: string,
    options?: { secret?: string | null; secretEnvVar?: string; cwd?: string },
  ): { ok: true; connection: PooledStdioConnection; reused: boolean } | { ok: false; error: string } {
    const parsed = parseSafeStdioCommand(command);
    if (!parsed.ok || !parsed.executable || !parsed.args) {
      return { ok: false, error: parsed.error || 'Invalid stdio command.' };
    }
    this.ensureReaper();
    const key = this.computeKey(command, options);
    const existing = this.connections.get(key);
    if (existing && existing.isAlive()) {
      existing.lastUsedAt = Date.now();
      return { ok: true, connection: existing, reused: true };
    }
    if (existing) {
      existing.teardown();
      this.connections.delete(key);
    }
    // LRU eviction when pool reaches capacity
    if (this.connections.size >= MAX_POOLED_SERVERS) {
      let oldestKey: string | null = null;
      let oldestTs = Infinity;
      for (const [k, c] of this.connections.entries()) {
        if (c.lastUsedAt < oldestTs) {
          oldestTs = c.lastUsedAt;
          oldestKey = k;
        }
      }
      if (oldestKey) {
        this.connections.get(oldestKey)?.teardown();
        this.connections.delete(oldestKey);
      }
    }

    const conn = new PooledStdioConnection(key, command, parsed.executable, parsed.args, options, (closedKey) => {
      if (this.connections.get(closedKey) === conn) {
        this.connections.delete(closedKey);
      }
    });
    this.connections.set(key, conn);
    return { ok: true, connection: conn, reused: false };
  }

  stats(): {
    activeConnections: number;
    maxConnections: number;
    entries: Array<{ command: string; callCount: number; cachedToolCount: number; lastUsedAt: string }>;
  } {
    const entries = Array.from(this.connections.values())
      .filter((c) => c.isAlive())
      .map((c) => ({
        command: redactSecrets(c.command),
        callCount: c.callCount,
        cachedToolCount: c.cachedTools.length,
        lastUsedAt: new Date(c.lastUsedAt).toISOString(),
      }));
    return { activeConnections: entries.length, maxConnections: MAX_POOLED_SERVERS, entries };
  }

  shutdownAll(): void {
    if (this.reaperTimer) {
      clearInterval(this.reaperTimer);
      this.reaperTimer = null;
    }
    for (const conn of this.connections.values()) {
      conn.teardown();
    }
    this.connections.clear();
  }
}

export const mcpStdioPool = new McpStdioConnectionPool();

export function getMcpStdioPoolStats() {
  return mcpStdioPool.stats();
}

export function shutdownMcpStdioPool(): void {
  mcpStdioPool.shutdownAll();
}

export async function probeMcpStdioServer(
  command: string,
  options?: { secret?: string | null; secretEnvVar?: string; timeoutMs?: number; cwd?: string },
): Promise<{ ok: boolean; latencyMs: number; tools: string[]; pooled?: boolean; error?: string }> {
  const started = Date.now();
  const timeoutMs = options?.timeoutMs ?? 10_000;
  const acquired = mcpStdioPool.getOrSpawn(command, options);
  if (!acquired.ok) {
    return { ok: false, latencyMs: 0, tools: [], error: acquired.error };
  }
  try {
    await acquired.connection.ensureInitialized(timeoutMs);
    const toolsResp = await acquired.connection.sendRequest('tools/list', {}, timeoutMs);
    if (toolsResp.error) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        tools: [],
        pooled: acquired.reused,
        error: toolsResp.error.message || 'MCP stdio tools/list returned an error.',
      };
    }
    const rawTools = Array.isArray(toolsResp.result?.tools)
      ? (toolsResp.result!.tools as Array<{ name?: string }>)
      : [];
    const tools = rawTools.map((t) => t.name).filter((n): n is string => typeof n === 'string');
    acquired.connection.cachedTools = tools;
    return { ok: true, latencyMs: Date.now() - started, tools, pooled: acquired.reused };
  } catch (err) {
    acquired.connection.teardown();
    return {
      ok: false,
      latencyMs: Date.now() - started,
      tools: [],
      error: redactSecrets(err instanceof Error ? err.message : String(err)),
    };
  }
}

export async function callMcpStdioTool(
  command: string,
  toolName: string,
  args: Record<string, unknown>,
  options?: { secret?: string | null; secretEnvVar?: string; timeoutMs?: number; cwd?: string },
): Promise<{ ok: boolean; latencyMs: number; result?: unknown; pooled?: boolean; error?: string }> {
  const started = Date.now();
  const timeoutMs = options?.timeoutMs ?? 12_000;
  const acquired = mcpStdioPool.getOrSpawn(command, options);
  if (!acquired.ok) {
    return { ok: false, latencyMs: 0, error: acquired.error };
  }
  try {
    await acquired.connection.ensureInitialized(timeoutMs);
    const callResp = await acquired.connection.sendRequest(
      'tools/call',
      { name: toolName, arguments: args },
      timeoutMs,
    );
    if (callResp.error) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        pooled: acquired.reused,
        error: callResp.error.message || 'MCP stdio tool call failed.',
      };
    }
    return { ok: true, latencyMs: Date.now() - started, result: callResp.result, pooled: acquired.reused };
  } catch (err) {
    acquired.connection.teardown();
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: redactSecrets(err instanceof Error ? err.message : String(err)),
    };
  }
}
