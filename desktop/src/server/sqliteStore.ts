import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SessionRecord, SessionStorageBackend } from './security';

export interface BrainToolTrace {
  id: string;
  tool: string;
  label: string;
  status: 'running' | 'ok' | 'error';
  durationMs?: number;
  summary: string;
  detail?: string;
}

export interface BrainArtifact {
  id: string;
  kind: 'plan' | 'diff' | 'walkthrough';
  title: string;
  summary: string;
  steps?: Array<{
    id: string;
    title: string;
    verticalCode?: string;
    cliId?: string;
    comment?: string;
    status: 'pending' | 'approved' | 'running' | 'done';
  }>;
  diffs?: Array<{
    id: string;
    filePath: string;
    summary: string;
    before: string;
    after: string;
    status: 'pending' | 'accepted' | 'rejected';
    checkpointId?: string;
  }>;
}

export interface RichBrainTurn {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinking?: string;
  toolTraces?: BrainToolTrace[];
  artifacts?: BrainArtifact[];
  metrics?: {
    durationMs?: number;
    inputTokens?: number;
    outputTokens?: number;
    provider?: string;
    toolRounds?: number;
  };
  checkpointId?: string;
  projectId?: string;
  verticalId?: string;
  createdAt: string;
}

export interface CheckpointFileSnapshot {
  filePath: string;
  existed: boolean;
  content: string;
}

export interface BrainCheckpoint {
  id: string;
  sessionId: string;
  turnId?: string;
  projectId?: string;
  label: string;
  files: CheckpointFileSnapshot[];
  createdAt: string;
}

export interface ConversationSummaryRow {
  sessionId: string;
  lastTurnAt: string;
  turnCount: number;
  preview: string;
  title?: string;
  pinned: boolean;
  projectId?: string;
}

export class KeplerSqliteAdapter implements SessionStorageBackend {
  readonly engine: 'sqlite-wal' | 'json-fallback' = 'sqlite-wal';
  readonly dbPath: string;
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;

      CREATE TABLE IF NOT EXISTS brain_turns (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        thinking TEXT,
        tool_traces_json TEXT,
        artifacts_json TEXT,
        metrics_json TEXT,
        checkpoint_id TEXT,
        project_id TEXT,
        vertical_id TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_brain_turns_session_created ON brain_turns(session_id, created_at);

      CREATE TABLE IF NOT EXISTS brain_checkpoints (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        turn_id TEXT,
        project_id TEXT,
        label TEXT NOT NULL,
        files_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_brain_checkpoints_session ON brain_checkpoints(session_id, created_at);

      CREATE TABLE IF NOT EXISTS brain_conversations (
        session_id TEXT PRIMARY KEY,
        title TEXT,
        pinned INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auth_sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);

      CREATE TABLE IF NOT EXISTS kv_store (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  saveStateBlob(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(key, value, new Date().toISOString());
  }

  loadStateBlob(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM kv_store WHERE key = ?').get(key) as
      | { value?: string }
      | undefined;
    return typeof row?.value === 'string' ? row.value : null;
  }

  saveAuthSession(session: SessionRecord): void {
    this.db
      .prepare(
        `INSERT INTO auth_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(token) DO UPDATE SET user_id = excluded.user_id, created_at = excluded.created_at, expires_at = excluded.expires_at`,
      )
      .run(session.token, session.userId, session.createdAt, session.expiresAt);
  }

  getAuthSession(token: string): SessionRecord | null {
    const row = this.db
      .prepare('SELECT token, user_id, created_at, expires_at FROM auth_sessions WHERE token = ?')
      .get(token) as
      | { token: string; user_id: string; created_at: number; expires_at: number }
      | undefined;
    if (!row) return null;
    return {
      token: row.token,
      userId: row.user_id,
      createdAt: Number(row.created_at),
      expiresAt: Number(row.expires_at),
    };
  }

  deleteAuthSession(token: string): void {
    this.db.prepare('DELETE FROM auth_sessions WHERE token = ?').run(token);
  }

  deleteAuthSessionsForUser(userId: string): void {
    this.db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(userId);
  }

  saveBrainTurn(turn: RichBrainTurn): void {
    this.db
      .prepare(
        `INSERT INTO brain_turns (
          id, session_id, role, content, thinking, tool_traces_json, artifacts_json, metrics_json, checkpoint_id, project_id, vertical_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          content = excluded.content,
          thinking = excluded.thinking,
          tool_traces_json = excluded.tool_traces_json,
          artifacts_json = excluded.artifacts_json,
          metrics_json = excluded.metrics_json,
          checkpoint_id = excluded.checkpoint_id,
          project_id = excluded.project_id,
          vertical_id = excluded.vertical_id`,
      )
      .run(
        turn.id,
        turn.sessionId,
        turn.role,
        turn.content,
        turn.thinking ?? null,
        turn.toolTraces ? JSON.stringify(turn.toolTraces) : null,
        turn.artifacts ? JSON.stringify(turn.artifacts) : null,
        turn.metrics ? JSON.stringify(turn.metrics) : null,
        turn.checkpointId ?? null,
        turn.projectId ?? null,
        turn.verticalId ?? null,
        turn.createdAt,
      );
  }

  private mapTurnRow(row: Record<string, unknown>): RichBrainTurn {
    const parseJson = <T>(raw: unknown): T | undefined => {
      if (typeof raw !== 'string' || !raw) return undefined;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return undefined;
      }
    };
    return {
      id: String(row.id),
      sessionId: String(row.session_id),
      role: row.role as RichBrainTurn['role'],
      content: String(row.content ?? ''),
      thinking: typeof row.thinking === 'string' ? row.thinking : undefined,
      toolTraces: parseJson<BrainToolTrace[]>(row.tool_traces_json),
      artifacts: parseJson<BrainArtifact[]>(row.artifacts_json),
      metrics: parseJson<RichBrainTurn['metrics']>(row.metrics_json),
      checkpointId: typeof row.checkpoint_id === 'string' ? row.checkpoint_id : undefined,
      projectId: typeof row.project_id === 'string' ? row.project_id : undefined,
      verticalId: typeof row.vertical_id === 'string' ? row.vertical_id : undefined,
      createdAt: String(row.created_at),
    };
  }

  listBrainTurns(sessionId: string): RichBrainTurn[] {
    const rows = this.db
      .prepare('SELECT * FROM brain_turns WHERE session_id = ? ORDER BY created_at ASC, rowid ASC')
      .all(sessionId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapTurnRow(r));
  }

  deleteBrainTurnsAfter(sessionId: string, turnIdOrCreatedAt: string): number {
    const byId = this.db
      .prepare('SELECT rowid, created_at FROM brain_turns WHERE session_id = ? AND id = ?')
      .get(sessionId, turnIdOrCreatedAt) as { rowid?: number; created_at?: string } | undefined;
    if (byId && typeof byId.rowid === 'number') {
      const info = this.db
        .prepare('DELETE FROM brain_turns WHERE session_id = ? AND rowid > ?')
        .run(sessionId, byId.rowid);
      return Number(info.changes ?? 0);
    }
    const info = this.db
      .prepare('DELETE FROM brain_turns WHERE session_id = ? AND created_at > ?')
      .run(sessionId, turnIdOrCreatedAt);
    return Number(info.changes ?? 0);
  }

  saveCheckpoint(cp: BrainCheckpoint): void {
    this.db
      .prepare(
        `INSERT INTO brain_checkpoints (id, session_id, turn_id, project_id, label, files_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET label = excluded.label, files_json = excluded.files_json`,
      )
      .run(
        cp.id,
        cp.sessionId,
        cp.turnId ?? null,
        cp.projectId ?? null,
        cp.label,
        JSON.stringify(cp.files),
        cp.createdAt,
      );
  }

  getCheckpoint(checkpointId: string): BrainCheckpoint | null {
    const row = this.db
      .prepare('SELECT * FROM brain_checkpoints WHERE id = ?')
      .get(checkpointId) as Record<string, unknown> | undefined;
    if (!row) return null;
    let files: CheckpointFileSnapshot[] = [];
    try {
      files = JSON.parse(String(row.files_json || '[]')) as CheckpointFileSnapshot[];
    } catch {
      files = [];
    }
    return {
      id: String(row.id),
      sessionId: String(row.session_id),
      turnId: typeof row.turn_id === 'string' ? row.turn_id : undefined,
      projectId: typeof row.project_id === 'string' ? row.project_id : undefined,
      label: String(row.label),
      files,
      createdAt: String(row.created_at),
    };
  }

  listCheckpoints(sessionId: string): BrainCheckpoint[] {
    const rows = this.db
      .prepare('SELECT * FROM brain_checkpoints WHERE session_id = ? ORDER BY created_at DESC, rowid DESC')
      .all(sessionId) as Array<Record<string, unknown>>;
    return rows.map((row) => {
      let files: CheckpointFileSnapshot[] = [];
      try {
        files = JSON.parse(String(row.files_json || '[]')) as CheckpointFileSnapshot[];
      } catch {
        files = [];
      }
      return {
        id: String(row.id),
        sessionId: String(row.session_id),
        turnId: typeof row.turn_id === 'string' ? row.turn_id : undefined,
        projectId: typeof row.project_id === 'string' ? row.project_id : undefined,
        label: String(row.label),
        files,
        createdAt: String(row.created_at),
      };
    });
  }

  getSessionTelemetry(sessionId: string): {
    sessionId: string;
    turnCount: number;
    toolCallCount: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalDurationMs: number;
    providers: string[];
    estimatedCostUsd: number;
  } {
    const turns = this.listBrainTurns(sessionId);
    let toolCallCount = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalDurationMs = 0;
    const providers = new Set<string>();
    for (const turn of turns) {
      if (turn.toolTraces) toolCallCount += turn.toolTraces.length;
      if (turn.metrics) {
        totalInputTokens += turn.metrics.inputTokens ?? 0;
        totalOutputTokens += turn.metrics.outputTokens ?? 0;
        totalDurationMs += turn.metrics.durationMs ?? 0;
        if (turn.metrics.provider) providers.add(turn.metrics.provider);
      }
    }
    const estimatedCostUsd = Number(
      ((totalInputTokens / 1_000_000) * 1.25 + (totalOutputTokens / 1_000_000) * 5.0).toFixed(4),
    );
    return {
      sessionId,
      turnCount: turns.length,
      toolCallCount,
      totalInputTokens,
      totalOutputTokens,
      totalDurationMs,
      providers: Array.from(providers),
      estimatedCostUsd,
    };
  }

  updateArtifactHunkStatus(opts: {
    sessionId?: string;
    turnId?: string;
    artifactId?: string;
    hunkId: string;
    status: 'pending' | 'accepted' | 'rejected';
    checkpointId?: string;
  }): boolean {
    const query = opts.turnId
      ? this.db.prepare('SELECT id, artifacts_json FROM brain_turns WHERE id = ?').all(opts.turnId)
      : opts.sessionId
        ? this.db.prepare('SELECT id, artifacts_json FROM brain_turns WHERE session_id = ?').all(opts.sessionId)
        : this.db.prepare('SELECT id, artifacts_json FROM brain_turns WHERE artifacts_json IS NOT NULL').all();

    let updated = false;
    for (const row of query as Array<{ id: string; artifacts_json?: string }>) {
      if (!row.artifacts_json) continue;
      let artifacts: BrainArtifact[];
      try {
        artifacts = JSON.parse(row.artifacts_json) as BrainArtifact[];
      } catch {
        continue;
      }
      let touched = false;
      for (const art of artifacts) {
        if (opts.artifactId && art.id !== opts.artifactId) continue;
        for (const diff of art.diffs ?? []) {
          if (diff.id === opts.hunkId) {
            diff.status = opts.status;
            if (opts.checkpointId) diff.checkpointId = opts.checkpointId;
            touched = true;
            updated = true;
          }
        }
      }
      if (touched) {
        this.db.prepare('UPDATE brain_turns SET artifacts_json = ? WHERE id = ?').run(JSON.stringify(artifacts), row.id);
      }
    }
    return updated;
  }

  listBrainSessionIds(limit = 60): ConversationSummaryRow[] {
    const rows = this.db
      .prepare(
        `SELECT
           t.session_id AS session_id,
           MAX(t.created_at) AS last_turn_at,
           COUNT(*) AS turn_count,
           (SELECT content FROM brain_turns t2 WHERE t2.session_id = t.session_id ORDER BY t2.created_at ASC LIMIT 1) AS first_content,
           (SELECT project_id FROM brain_turns t3 WHERE t3.session_id = t.session_id AND t3.project_id IS NOT NULL LIMIT 1) AS project_id,
           c.title AS title,
           COALESCE(c.pinned, 0) AS pinned,
           COALESCE(c.archived, 0) AS archived
         FROM brain_turns t
         LEFT JOIN brain_conversations c ON c.session_id = t.session_id
         GROUP BY t.session_id
         HAVING archived = 0
         ORDER BY pinned DESC, last_turn_at DESC
         LIMIT ?`,
      )
      .all(Math.max(1, limit)) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      sessionId: String(r.session_id),
      lastTurnAt: String(r.last_turn_at),
      turnCount: Number(r.turn_count ?? 0),
      preview: String(r.first_content ?? '').slice(0, 140),
      title: typeof r.title === 'string' && r.title ? r.title : undefined,
      pinned: Number(r.pinned ?? 0) === 1,
      projectId: typeof r.project_id === 'string' ? r.project_id : undefined,
    }));
  }

  searchBrainConversations(query: string, limit = 30): ConversationSummaryRow[] {
    if (!query.trim()) return this.listBrainSessionIds(limit);
    const needle = `%${query.trim().toLowerCase()}%`;
    const rows = this.db
      .prepare(
        `SELECT
           t.session_id AS session_id,
           MAX(t.created_at) AS last_turn_at,
           COUNT(*) AS turn_count,
           MAX(CASE WHEN LOWER(t.content) LIKE ? THEN t.content ELSE '' END) AS matched_content,
           (SELECT project_id FROM brain_turns t3 WHERE t3.session_id = t.session_id AND t3.project_id IS NOT NULL LIMIT 1) AS project_id,
           c.title AS title,
           COALESCE(c.pinned, 0) AS pinned,
           COALESCE(c.archived, 0) AS archived
         FROM brain_turns t
         LEFT JOIN brain_conversations c ON c.session_id = t.session_id
         WHERE COALESCE(c.archived, 0) = 0
           AND (LOWER(t.content) LIKE ? OR LOWER(COALESCE(c.title, '')) LIKE ?)
         GROUP BY t.session_id
         ORDER BY pinned DESC, last_turn_at DESC
         LIMIT ?`,
      )
      .all(needle, needle, needle, Math.max(1, limit)) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      sessionId: String(r.session_id),
      lastTurnAt: String(r.last_turn_at),
      turnCount: Number(r.turn_count ?? 0),
      preview: String(r.matched_content || '').slice(0, 140),
      title: typeof r.title === 'string' && r.title ? r.title : undefined,
      pinned: Number(r.pinned ?? 0) === 1,
      projectId: typeof r.project_id === 'string' ? r.project_id : undefined,
    }));
  }

  upsertConversationMeta(
    sessionId: string,
    meta: { title?: string; pinned?: boolean; archived?: boolean },
  ): void {
    const existing = this.db
      .prepare('SELECT title, pinned, archived FROM brain_conversations WHERE session_id = ?')
      .get(sessionId) as { title?: string; pinned?: number; archived?: number } | undefined;
    const title = meta.title !== undefined ? meta.title : existing?.title ?? null;
    const pinned = meta.pinned !== undefined ? (meta.pinned ? 1 : 0) : Number(existing?.pinned ?? 0);
    const archived = meta.archived !== undefined ? (meta.archived ? 1 : 0) : Number(existing?.archived ?? 0);
    this.db
      .prepare(
        `INSERT INTO brain_conversations (session_id, title, pinned, archived, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET
           title = excluded.title,
           pinned = excluded.pinned,
           archived = excluded.archived,
           updated_at = excluded.updated_at`,
      )
      .run(sessionId, title, pinned, archived, new Date().toISOString());
  }

  deleteConversation(sessionId: string): void {
    this.db.prepare('DELETE FROM brain_turns WHERE session_id = ?').run(sessionId);
    this.db.prepare('DELETE FROM brain_checkpoints WHERE session_id = ?').run(sessionId);
    this.db.prepare('DELETE FROM brain_conversations WHERE session_id = ?').run(sessionId);
  }

  forkConversation(sourceSessionId: string, newSessionId?: string, title?: string): number {
    const targetId = newSessionId || `stream-${randomUUID().slice(0, 10)}`;
    const turns = this.listBrainTurns(sourceSessionId);
    for (const turn of turns) {
      this.saveBrainTurn({
        ...turn,
        id: `trn-${randomUUID().slice(0, 10)}`,
        sessionId: targetId,
      });
    }
    const resolvedTitle = title?.trim() || `Fork of ${sourceSessionId}`;
    this.upsertConversationMeta(targetId, { title: resolvedTitle, pinned: false, archived: false });
    return turns.length;
  }

  getStreamTurnsCount(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM brain_turns').get() as { cnt?: number } | undefined;
    return Number(row?.cnt ?? 0);
  }

  getStats(): { engine: 'sqlite-wal'; dbPath: string; auditRows: number; streamTurns: number } {
    return {
      engine: this.engine,
      dbPath: this.dbPath,
      auditRows: 0,
      streamTurns: this.getStreamTurnsCount(),
    };
  }

  close(): void {
    this.db.close();
  }
}
