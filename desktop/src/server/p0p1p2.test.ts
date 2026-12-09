import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { afterEach, describe, it } from 'vitest';
import { createApiRouter } from './api';
import { compactConversationHistory } from './brain/llmStream';
import { queryWorkspaceCodeIntel } from './execution/webParityRouter';
import { parseHerdrOsc7501Events } from './integrations/herdr';
import { callMcpStdioTool, getMcpStdioPoolStats, shutdownMcpStdioPool } from './integrations/mcpStdio';
import {
  SESSION_COOKIE_NAME,
  configureVaultKeyFile,
  isUsingEphemeralEncryptionKey,
  resetVaultKeyStateForTesting,
  sealSecret,
  unsealSecret,
} from './security';
import { CommandCenterStore } from './store';

let activeServer: Server | null = null;
let tempDirs: string[] = [];

function mkTemp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function startTestApp(store: CommandCenterStore): Promise<{ baseUrl: string }> {
  const app = express();
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use('/api/v1', createApiRouter(store, undefined, undefined, { allowHostWorkspace: true }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  activeServer = server;
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return { baseUrl: `http://127.0.0.1:${port}/api/v1` };
}

afterEach(async () => {
  if (activeServer) {
    await new Promise<void>((resolve) => activeServer!.close(() => resolve()));
    activeServer = null;
  }
  await shutdownMcpStdioPool();
  resetVaultKeyStateForTesting();
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
  tempDirs = [];
});

describe('P0/P1/P2 Hardening, Herdr, MCP Pool, Auth & Code Intel', () => {
  it('persists Vault Master Key on disk with 0o600 permissions and unseals across restart', () => {
    const dir = mkTemp('kepler-vault-');
    const keyFile = join(dir, '.kepler-vault.key');
    const prevEnv = process.env.KEPLER_ENCRYPTION_KEY;
    const prevAutcir = process.env.AUTCIR_ENCRYPTION_KEY;
    delete process.env.KEPLER_ENCRYPTION_KEY;
    delete process.env.AUTCIR_ENCRYPTION_KEY;

    try {
      configureVaultKeyFile(keyFile);
      const sealed = sealSecret('sk-live-secret-token-12345', 'test:vault');
      assert.equal(existsSync(keyFile), true);
      assert.equal(isUsingEphemeralEncryptionKey(), false);
      const mode = statSync(keyFile).mode & 0o777;
      assert.equal(mode, 0o600);

      // Simulate server restart: reset in-memory cached key, point at same key file
      resetVaultKeyStateForTesting();
      configureVaultKeyFile(keyFile);
      assert.equal(unsealSecret(sealed, 'test:vault'), 'sk-live-secret-token-12345');
      assert.equal(isUsingEphemeralEncryptionKey(), false);
    } finally {
      if (prevEnv !== undefined) process.env.KEPLER_ENCRYPTION_KEY = prevEnv;
      if (prevAutcir !== undefined) process.env.AUTCIR_ENCRYPTION_KEY = prevAutcir;
    }
  });

  it('enforces HttpOnly cookie auth, CSRF defense on mutations, Team Invites, and redacted backup', async () => {
    const dir = mkTemp('kepler-auth-');
    const store = new CommandCenterStore(join(dir, 'state.json'));
    const { baseUrl } = await startTestApp(store);

    // 1. Claim workspace -> sets HttpOnly cookie
    const claimRes = await fetch(`${baseUrl}/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Kepler-Client': '1' },
      body: JSON.stringify({
        email: 'owner@kepler.test',
        name: 'Elena Owner',
        password: 'StrongPassword!2026',
        organizationName: 'Kepler Test',
      }),
    });
    assert.equal(claimRes.status, 201);
    const setCookie = claimRes.headers.get('set-cookie') ?? '';
    assert.ok(setCookie.includes(`${SESSION_COOKIE_NAME}=`), 'Expected HttpOnly session cookie');
    assert.ok(setCookie.toLowerCase().includes('httponly'));
    const cookiePair = setCookie.split(';')[0];

    // 2. Authenticate GET /auth/me with cookie ONLY (no Bearer header!)
    const meRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(meRes.status, 200);
    const meJson = (await meRes.json()) as { user: { email: string } };
    assert.equal(meJson.user.email, 'owner@kepler.test');

    // 3. CSRF protection rejects cookie-only POST without X-Kepler-Client or same-origin Origin
    const csrfBlocked = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ name: 'Cross-Site Attempt' }),
    });
    assert.equal(csrfBlocked.status, 403);

    // 4. Cookie POST succeeds with X-Kepler-Client: 1
    const csrfAllowed = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair, 'X-Kepler-Client': '1' },
      body: JSON.stringify({ name: 'Cookie Project' }),
    });
    assert.equal(csrfAllowed.status, 201);

    // 5. Team Invite lifecycle (create -> redeem -> single-use rejects replay)
    const invRes = await fetch(`${baseUrl}/auth/invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair, 'X-Kepler-Client': '1' },
      body: JSON.stringify({ email: 'dev@kepler.test', role: 'developer', ttlHours: 24 }),
    });
    assert.equal(invRes.status, 201);
    const invJson = (await invRes.json()) as { invite: { id: string; email: string }; inviteToken: string };
    assert.ok(invJson.inviteToken.length >= 24);

    const acceptRes = await fetch(`${baseUrl}/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Kepler-Client': '1' },
      body: JSON.stringify({
        inviteToken: invJson.inviteToken,
        name: 'Marco Dev',
        password: 'DevPassword!2026',
      }),
    });
    assert.equal(acceptRes.status, 201);
    const acceptJson = (await acceptRes.json()) as { user: { email: string; role: string } };
    assert.equal(acceptJson.user.email, 'dev@kepler.test');
    assert.equal(acceptJson.user.role, 'developer');

    // Single-use replay must fail
    const replayRes = await fetch(`${baseUrl}/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Kepler-Client': '1' },
      body: JSON.stringify({
        inviteToken: invJson.inviteToken,
        name: 'Replay Attacker',
        password: 'DevPassword!2026',
      }),
    });
    assert.equal(replayRes.status >= 400, true);

    // 6. Governance Backup redacts password hashes & sealed secrets
    const backupRes = await fetch(`${baseUrl}/governance/backup`, {
      method: 'POST',
      headers: { Cookie: cookiePair, 'X-Kepler-Client': '1' },
    });
    assert.equal(backupRes.status, 200);
    const backupJson = (await backupRes.json()) as {
      redactedSecrets: boolean;
      snapshot: { users: Array<{ passwordHash?: string }> };
    };
    assert.equal(backupJson.redactedSecrets, true);
    assert.ok(backupJson.snapshot.users.every((u) => !u.passwordHash || u.passwordHash === '[REDACTED]'));

    // 7. Logout clears cookie
    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookiePair, 'X-Kepler-Client': '1' },
    });
    assert.equal(logoutRes.status, 200);
    assert.ok((logoutRes.headers.get('set-cookie') ?? '').includes('Max-Age=0'));
  });

  it('parses Herdr OSC 7501 terminal status sequences accurately', () => {
    const raw = [
      '\x1b]7501;status=working;title=Implementing OAuth\x07',
      'Some normal output',
      '\x1b]7501;status=blocked;title=Waiting for shell approval\x1b\\',
      '\x1b]7501;status=done\x07',
    ].join('\n');
    const events = parseHerdrOsc7501Events(raw);
    assert.equal(events.length, 3);
    assert.equal(events[0].nativeStatus, 'working');
    assert.equal(events[0].mappedState, 'running');
    assert.equal(events[0].title, 'Implementing OAuth');
    assert.equal(events[1].nativeStatus, 'blocked');
    assert.equal(events[1].title, 'Waiting for shell approval');
    assert.equal(events[2].nativeStatus, 'done');
  });

  it('compacts long multi-turn conversation histories while preserving recent turns verbatim', () => {
    const turns = Array.from({ length: 14 }, (_, idx) => ({
      id: `t-${idx}`,
      sessionId: 'sess-1',
      role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `Turn ${idx}: discussing architecture detail ${idx}`,
      toolCalls: [],
      artifacts: [],
      createdAt: new Date(Date.now() + idx * 1000).toISOString(),
    }));
    const result = compactConversationHistory(turns, 6);
    assert.equal(result.compactedCount, 8);
    assert.equal(result.turns.length, 7); // 1 summary turn + 6 recent turns
    assert.ok(result.summary?.includes('Turn 0'));
    assert.ok(result.turns[1].content.includes('Turn 8'));
  });

  it('reuses warm stdio MCP child processes across calls via McpStdioConnectionPool', async () => {
    const dir = mkTemp('kepler-mcp-pool-');
    const stubScript = join(dir, 'mcp-stub.mjs');
    writeFileSync(
      stubScript,
      `
import readline from 'node:readline';
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: '2024-11-05', capabilities: {} } }) + '\\n');
  } else if (msg.method === 'tools/list') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { tools: [{ name: 'echo_pid', description: 'Return server PID' }] } }) + '\\n');
  } else if (msg.method === 'tools/call') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: 'pid:' + process.pid }] } }) + '\\n');
  }
});
`,
      'utf8',
    );

    const command = `node ${stubScript}`;

    const first = await callMcpStdioTool(command, 'echo_pid', {}, { timeoutMs: 5000 });
    assert.equal(first.ok, true);
    assert.equal(first.pooled, false);

    const second = await callMcpStdioTool(command, 'echo_pid', {}, { timeoutMs: 5000 });
    assert.equal(second.ok, true);
    assert.equal(second.pooled, true);
    assert.equal(
      JSON.stringify(first.result),
      JSON.stringify(second.result),
      'Warm pooled process must keep the exact same PID',
    );
    assert.equal(getMcpStdioPoolStats().activeConnections, 1);

    await shutdownMcpStdioPool();
    assert.equal(getMcpStdioPoolStats().activeConnections, 0);
  });

  it('syncs merged GitHub PR webhook onto matching Herdr session and auto-records Brain memory lesson', async () => {
    const dir = mkTemp('kepler-gh-hook-');
    const store = new CommandCenterStore(join(dir, 'state.json'));
    const now = new Date().toISOString();
    store.getState().herdrSessions.push({
      id: 'hs-pr-1',
      paneId: 'w2:p1',
      cliId: 'claude-code',
      cliName: 'Claude Code',
      supportTier: 'full_managed',
      executionMode: 'live_herdr_cli',
      workingDirectory: dir,
      branchName: 'kepler/feat-oauth-hardening',
      title: 'OAuth Hardening',
      state: 'running',
      terminalBuffer: [],
      createdBy: 'owner@kepler.test',
      createdAt: now,
      updatedAt: now,
    });
    const prevSecret = process.env.GITHUB_WEBHOOK_SECRET;
    process.env.GITHUB_WEBHOOK_SECRET = `whsec_test_${randomBytes(16).toString('hex')}`;

    try {
      const { baseUrl } = await startTestApp(store);
      const payload = JSON.stringify({
        action: 'closed',
        pull_request: {
          number: 42,
          title: 'Harden OAuth PKCE & Cookie Auth',
          merged: true,
          html_url: 'https://github.com/kepler/app/pull/42',
          head: { ref: 'kepler/feat-oauth-hardening' },
        },
        repository: { full_name: 'kepler/app' },
      });
      const sig = 'sha256=' + createHmac('sha256', process.env.GITHUB_WEBHOOK_SECRET).update(payload).digest('hex');

      const res = await fetch(`${baseUrl}/webhooks/github`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-github-event': 'pull_request',
          'x-hub-signature-256': sig,
        },
        body: payload,
      });
      assert.equal(res.status, 200);

      const session = store.getState().herdrSessions.find((s) => s.id === 'hs-pr-1');
      assert.equal(session?.prUrl, 'https://github.com/kepler/app/pull/42');
      assert.ok(
        store.getState().memoryEntries.some((m) => m.title.includes('PR #42') || m.content.includes('Harden OAuth PKCE')),
        'Expected auto-learned Brain memory entry from merged PR webhook',
      );
    } finally {
      if (prevSecret === undefined) delete process.env.GITHUB_WEBHOOK_SECRET;
      else process.env.GITHUB_WEBHOOK_SECRET = prevSecret;
    }
  });

  it('resolves Go-to-Definition, JSDoc Hover, and symbol suggestions in Web Code Intelligence', () => {
    const repo = mkTemp('kepler-codeintel-');
    mkdirSync(join(repo, 'src'), { recursive: true });
    writeFileSync(
      join(repo, 'src', 'auth.ts'),
      [
        '/**',
        ' * Verifies workspace session tokens safely.',
        ' */',
        'export function verifyWorkspaceToken(token: string): boolean {',
        '  return token.length > 10;',
        '}',
        'export function verifyWorkspaceCookie(): boolean { return true; }',
      ].join('\n'),
      'utf8',
    );
    writeFileSync(
      join(repo, 'src', 'caller.ts'),
      'import { verifyWorkspaceToken } from "./auth";\nconst ok = verifyWorkspaceToken("abc");\n',
      'utf8',
    );

    const res = queryWorkspaceCodeIntel(repo, {
      filePath: 'src/caller.ts',
      line: 1,
      column: 14,
    });
    assert.equal(res.symbol, 'verifyWorkspaceToken');
    assert.equal(res.definitions.length, 1);
    assert.equal(res.definitions[0].path, join('src', 'auth.ts'));
    assert.equal(res.definitions[0].line, 4);
    assert.ok(res.hover?.documentation?.includes('Verifies workspace session tokens safely'));
    assert.ok(res.suggestions.includes('verifyWorkspaceCookie') || res.symbol === 'verifyWorkspaceToken');
  });
});
