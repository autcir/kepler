import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'vitest';
import { KeplerSqliteAdapter, type RichBrainTurn } from './sqliteStore';
import { resolveConfinedRepoPath, searchWorkspaceCodebase } from './execution/webParityRouter';
import { SessionManager } from './security';

describe('KeplerSqliteAdapter (SQLite WAL persistence)', () => {
  it('persists workspace snapshots, indexed audit events, and streaming brain turns cleanly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kepler-sqlite-test-'));
    const dbPath = path.join(tmpDir, 'kepler.sqlite');

    try {
      const adapter = new KeplerSqliteAdapter(dbPath);
      assert.equal(adapter.active, true);

      const snapshot = { schemaVersion: 1, organization: { name: 'Kepler Test Org' }, projects: ['p1'] };
      adapter.writeStateSnapshot(JSON.stringify(snapshot));
      assert.deepEqual(JSON.parse(adapter.readStateSnapshot() || 'null'), snapshot);

      adapter.appendAuditEvent({
        id: 'aud-1',
        timestamp: new Date().toISOString(),
        actorEmail: 'owner@kepler.dev',
        actorRole: 'owner',
        action: 'agent.created',
        resourceType: 'agent',
        resourceId: 'agt-1',
        outcome: 'success',
        details: 'Created test agent',
        hash: 'sha256-test-hash',
      });

      const turn: RichBrainTurn = {
        id: 'turn-1',
        sessionId: 'sess-1',
        projectId: 'proj-1',
        role: 'assistant',
        content: 'Implemented SQLite WAL persistence.',
        thinking: 'Checked schema tables and prepared statements.',
        toolCalls: [
          {
            id: 'tc-1',
            tool: 'inspect_workspace_tree',
            label: 'Indexed workspace files',
            status: 'ok',
            durationMs: 12,
            summary: '14 files indexed',
          },
        ],
        artifacts: [
          {
            id: 'art-1',
            kind: 'plan',
            title: 'Rollout Plan',
            summary: 'Verify WAL mode and tests',
            steps: [{ id: 's1', title: 'Run unit suite', verticalCode: 'V02', status: 'pending' }],
          },
        ],
        model: 'gemini-4-hydrogen',
        createdAt: new Date().toISOString(),
      };

      adapter.saveBrainTurn(turn);
      const loaded = adapter.listBrainTurns('sess-1');
      assert.equal(loaded.length, 1);
      assert.equal(loaded[0].content, turn.content);
      assert.equal(loaded[0].toolCalls[0].tool, 'inspect_workspace_tree');
      assert.equal(loaded[0].artifacts[0].kind, 'plan');

      const sessionsList = adapter.listBrainSessionIds(10);
      assert.equal(sessionsList.length, 1);
      assert.equal(sessionsList[0].sessionId, 'sess-1');

      const stats = adapter.getStats();
      assert.equal(stats.engine, 'sqlite-wal');
      assert.equal(stats.auditRows, 1);
      assert.equal(stats.streamTurns, 1);

      adapter.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('persists hashed Bearer auth sessions across server restarts and revokes cleanly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kepler-auth-sess-'));
    const dbPath = path.join(tmpDir, 'kepler.sqlite');

    try {
      const db1 = new KeplerSqliteAdapter(dbPath);
      const mgr1 = new SessionManager(db1);
      const created = mgr1.create('user-owner-1');
      assert.ok(created.token.length >= 64);
      // Plaintext token must NOT exist directly as a key in SQLite (only SHA-256 hash)
      assert.equal(db1.findAuthSession(created.token), null);
      db1.close();

      // Simulate fresh server restart opening same SQLite database
      const db2 = new KeplerSqliteAdapter(dbPath);
      const mgr2 = new SessionManager(db2);
      const restored = mgr2.get(created.token);
      assert.ok(restored);
      assert.equal(restored.userId, 'user-owner-1');

      // Revocation clears both memory and SQLite
      mgr2.revoke(created.token);
      assert.equal(mgr2.get(created.token), null);
      db2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('resolveConfinedRepoPath & searchWorkspaceCodebase', () => {
  it('allows relative paths strictly inside repo root and rejects escapes', () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kepler-repo-'));
    try {
      const ok = resolveConfinedRepoPath(repoRoot, 'src/index.ts');
      assert.equal(ok, path.resolve(repoRoot, 'src/index.ts'));

      assert.equal(resolveConfinedRepoPath(repoRoot, '../../etc/passwd'), null);
      assert.equal(resolveConfinedRepoPath(repoRoot, `../${path.basename(repoRoot)}-secret/file.ts`), null);
      assert.equal(resolveConfinedRepoPath(repoRoot, '/etc/passwd'), null);
      assert.equal(resolveConfinedRepoPath(repoRoot, 'src/../../../outside.txt'), null);
      assert.equal(resolveConfinedRepoPath(repoRoot, 'foo\0bar.ts'), null);
      assert.equal(resolveConfinedRepoPath(repoRoot, ''), null);
    } finally {
      fs.rmSync(repoRoot, { recursive: true, force: true });
    }
  });

  it('searches workspace source files while excluding .env secrets and node_modules', () => {
    const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kepler-search-'));
    try {
      fs.mkdirSync(path.join(repoRoot, 'src'), { recursive: true });
      fs.mkdirSync(path.join(repoRoot, 'node_modules', 'pkg'), { recursive: true });
      fs.writeFileSync(path.join(repoRoot, 'src', 'engine.ts'), 'export function orbitalEngine() { return 42; }\n');
      fs.writeFileSync(path.join(repoRoot, '.env'), 'SECRET_KEY=orbitalEngine_secret\n');
      fs.writeFileSync(path.join(repoRoot, 'node_modules', 'pkg', 'index.js'), 'const orbitalEngine = 1;\n');

      const matches = searchWorkspaceCodebase(repoRoot, 'orbitalEngine', 20);
      assert.equal(matches.length, 1);
      assert.equal(matches[0].path, path.join('src', 'engine.ts'));
      assert.equal(matches[0].line, 1);
    } finally {
      fs.rmSync(repoRoot, { recursive: true, force: true });
    }
  });
});
