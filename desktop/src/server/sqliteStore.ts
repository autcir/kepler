import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface BrainToolTrace {
  id: string;
  tool: string;
  label: string;
  status: 'running' | 'ok' | 'error';
  durationMs?: number;
  summary: string;
  detail?: string;
}

export interface BrainDiffHunk {
  id: string;
  filePath: string;
  summary: string;
  before: string;
  after: string;
  status: 'pending' | 'accepted' | 'rejected';
  checkpointId?: string;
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
  diffs?: BrainDiffHunk[];
}

export interface BrainTurnMetrics {
  durationMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  provider?: string;
  toolRounds?: number;
}

export interface RichBrainTurn {
  id: string;
  sessionId: string;
  projectId?: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  toolCalls: BrainToolTrace[];
  artifacts: BrainArtifact[];
  model?: string;
  verticalId?: string;
  attachments?: Array<{ name: string; mimeType: string; sizeBytes: number }>;
  metrics?: BrainTurnMetrics;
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

export interface BrainSessionSummaryRow {
  sessionId: string;
  lastTurnAt: string;
  turnCount: number;
  preview: string;
  title?: string;
  pinned: boolean;
  projectId?: string;
}

export class KeplerSqliteAdapter {
  readonly dbPath: string;
  private readonly db: DatabaseSync;
  private closed = false;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS auth_sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS brain_turns (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        session_id TEXT NOT NULL,
        project_id TEXT,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        thinking TEXT,
        tool_calls_json TEXT NOT NULL,
        artifacts_json TEXT NOT NULL,
        model TEXT,
        vertical_id TEXT,
        attachments_json TEXT,
        metrics_json TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_brain_turns_session_seq ON brain_turns (session_id, seq);

      CREATE TABLE IF NOT EXISTS brain_conversation_meta (
        session_id TEXT PRIMARY KEY,
        title TEXT,
        pinned INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS brain_checkpoints (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        session_id TEXT NOT NULL,
        turn_id TEXT,
        project_id TEXT,
        label TEXT NOT NULL,
        files_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_brain_checkpoints_session ON brain_checkpoints (session_id, seq);

      CREATE TABLE IF NOT EXISTS kv_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }

  private safeJson<T>(raw: unknown, fallback: T): T {
    if (typeof raw !== 'string' || !raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  saveSession(token: string, userId: string, expiresAt: string): void {
    if (this.closed) return;
    this.db
      .prepare('INSERT OR REPLACE INTO auth_sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
      .run(token, userId, expiresAt);
  }

  getSession(token: string): { token: string; userId: string; expiresAt: string } | null {
    if (this.closed) return null;
    const row = this.db
      .prepare('SELECT token, user_id, expires_at FROM auth_sessions WHERE token = ?')
      .get(token) as { token: string; user_id: string; expires_at: string } | undefined;
    if (!row) return null;
    return { token: row.token, userId: row.user_id, expiresAt: row.expires_at };
  }

  deleteSession(token: string): void {
    if (this.closed) return;
    this.db.prepare('DELETE FROM auth_sessions WHERE token = ?').run(token);
  }

  deleteSessionsForUser(userId: string): void {
    if (this.closed) return;
    this.db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(userId);
  }

  saveBrainTurn(turn: RichBrainTurn): void {
    if (this.closed) return;
    this.db
      .prepare(
        `INSERT INTO brain_turns (
          id, session_id, project_id, role, content, thinking,
          tool_calls_json, artifacts_json, model, vertical_id,
          attachments_json, metrics_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          content = excluded.content,
          thinking = excluded.thinking,
          tool_calls_json = excluded.tool_calls_json,
          artifacts_json = excluded.artifacts_json,
          model = excluded.model,
          vertical_id = excluded.vertical_id,
          metrics_json = excluded.metrics_json`,
      )
      .run(
        turn.id,
        turn.sessionId,
        turn.projectId ?? null,
        turn.role,
        turn.content,
        turn.thinking ?? null,
        JSON.stringify(turn.toolCalls ?? []),
        JSON.stringify(turn.artifacts ?? []),
        turn.model ?? null,
        turn.verticalId ?? null,
        turn.attachments ? JSON.stringify(turn.attachments) : null,
        turn.metrics ? JSON.stringify(turn.metrics) : null,
        turn.createdAt,
      );
  }

  private mapTurnRow(row: Record<string, unknown>): RichBrainTurn {
    return {
      id: String(row.id),
      sessionId: String(row.session_id),
      projectId: typeof row.project_id === 'string' && row.project_id ? row.project_id : undefined,
      role: row.role === 'user' ? 'user' : 'assistant',
      content: String(row.content ?? ''),
      thinking: typeof row.thinking === 'string' && row.thinking ? row.thinking : undefined,
      toolCalls: this.safeJson<BrainToolTrace[]>(row.tool_calls_json, []),
      artifacts: this.safeJson<BrainArtifact[]>(row.artifacts_json, []),
      model: typeof row.model === 'string' && row.model ? row.model : undefined,
      verticalId: typeof row.vertical_id === 'string' && row.vertical_id ? row.vertical_id : undefined,
      attachments: this.safeJson<RichBrainTurn['attachments']>(row.attachments_json, undefined),
      metrics: this.safeJson<BrainTurnMetrics | undefined>(row.metrics_json, undefined),
      createdAt: String(row.created_at),
    };
  }

  listBrainTurns(sessionId: string): RichBrainTurn[] {
    if (this.closed) return [];
    const rows = this.db
      .prepare('SELECT * FROM brain_turns WHERE session_id = ? ORDER BY seq ASC')
      .all(sessionId) as Array<Record<string, unknown>>;
    return rows.map((row) => this.mapTurnRow(row));
  }

  deleteBrainTurnsAfter(sessionId: string, turnId: string): number {
    if (this.closed) return 0;
    const anchor = this.db
      .prepare('SELECT seq FROM brain_turns WHERE session_id = ? AND id = ?')
      .get(sessionId, turnId) as { seq: number } | undefined;
    if (!anchor) return 0;
    const res = this.db
      .prepare('DELETE FROM brain_turns WHERE session_id = ? AND seq >= ?')
      .run(sessionId, anchor.seq);
    return Number(res.changes ?? 0);
  }

  upsertConversationMeta(
    sessionId: string,
    patch: { title?: string; pinned?: boolean; archived?: boolean },
  ): void {
    if (this.closed) return;
    const existing = this.db
      .prepare('SELECT title, pinned, archived FROM brain_conversation_meta WHERE session_id = ?')
      .get(sessionId) as { title: string | null; pinned: number; archived: number } | undefined;
    const title = patch.title !== undefined ? patch.title : (existing?.title ?? null);
    const pinned = patch.pinned !== undefined ? (patch.pinned ? 1 : 0) : (existing?.pinned ?? 0);
    const archived = patch.archived !== undefined ? (patch.archived ? 1 : 0) : (existing?.archived ?? 0);
    this.db
      .prepare(
        `INSERT INTO brain_conversation_meta (session_id, title, pinned, archived, updated_at)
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
    if (this.closed) return;
    this.db.prepare('DELETE FROM brain_turns WHERE session_id = ?').run(sessionId);
    this.db.prepare('DELETE FROM brain_checkpoints WHERE session_id = ?').run(sessionId);
    this.db.prepare('DELETE FROM brain_conversation_meta WHERE session_id = ?').run(sessionId);
  }

  forkConversation(sourceSessionId: string, newSessionId: string, title?: string): number {
    if (this.closed) return 0;
    const turns = this.listBrainTurns(sourceSessionId);
    for (const turn of turns) {
      this.saveBrainTurn({
        ...turn,
        id: `${turn.id}-fork-${Math.random().toString(36).slice(2, 7)}`,
        sessionId: newSessionId,
      });
    }
    if (title) {
      this.upsertConversationMeta(newSessionId, { title, pinned: false, archived: false });
    }
    return turns.length;
  }

  listBrainSessionIds(limit = 60): BrainSessionSummaryRow[] {
    if (this.closed) return [];
    const rows = this.db
      .prepare(
        `SELECT
           t.session_id AS session_id,
           MAX(t.created_at) AS last_turn_at,
           COUNT(*) AS turn_count,
           MAX(t.project_id) AS project_id,
           (SELECT content FROM brain_turns t2 WHERE t2.session_id = t.session_id ORDER BY t2.seq ASC LIMIT 1) AS first_content,
           m.title AS title,
           COALESCE(m.pinned, 0) AS pinned,
           COALESCE(m.archived, 0) AS archived
         FROM brain_turns t
         LEFT JOIN brain_conversation_meta m ON m.session_id = t.session_id
         GROUP BY t.session_id
         HAVING archived = 0
         ORDER BY pinned DESC, last_turn_at DESC
         LIMIT ?`,
      )
      .all(Math.max(1, limit)) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      sessionId: String(r.session_id),
      lastTurnAt: String(r.last_turn_at ?? ''),
      turnCount: Number(r.turn_count ?? 0),
      preview: String(r.first_content ?? '').replace(/\s+/g, ' ').trim().slice(0, 140),
      title: typeof r.title === 'string' && r.title ? r.title : undefined,
      pinned: Number(r.pinned ?? 0) === 1,
      projectId: typeof r.project_id === 'string' && r.project_id ? r.project_id : undefined,
    }));
  }

  searchBrainConversations(query: string, limit = 30): BrainSessionSummaryRow[] {
    if (this.closed) return [];
    const q = query.trim().toLowerCase();
    const all = this.listBrainSessionIds(200);
    if (!q) return all.slice(0, limit);
    const matchedIds = new Set<string>();
    const rows = this.db
      .prepare('SELECT DISTINCT session_id FROM brain_turns WHERE LOWER(content) LIKE ? LIMIT ?')
      .all(`%${q}%`, Math.max(1, limit * 2)) as Array<{ session_id: string }>;
    for (const r of rows) matchedIds.add(r.session_id);
    return all
      .filter((s) => matchedIds.has(s.sessionId) || (s.title ?? '').toLowerCase().includes(q) || s.preview.toLowerCase().includes(q))
      .slice(0, limit);
  }

  saveCheckpoint(checkpoint: BrainCheckpoint): void {
    if (this.closed) return;
    this.db
      .prepare(
        `INSERT OR REPLACE INTO brain_checkpoints (id, session_id, turn_id, project_id, label, files_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        checkpoint.id,
        checkpoint.sessionId,
        checkpoint.turnId ?? null,
        checkpoint.projectId ?? null,
        checkpoint.label,
        JSON.stringify(checkpoint.files ?? []),
        checkpoint.createdAt,
      );
  }

  getCheckpoint(checkpointId: string): BrainCheckpoint | null {
    if (this.closed) return null;
    const row = this.db
      .prepare('SELECT * FROM brain_checkpoints WHERE id = ?')
      .get(checkpointId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      sessionId: String(row.session_id),
      turnId: typeof row.turn_id === 'string' && row.turn_id ? row.turn_id : undefined,
      projectId: typeof row.project_id === 'string' && row.project_id ? row.project_id : undefined,
      label: String(row.label),
      files: this.safeJson<CheckpointFileSnapshot[]>(row.files_json, []),
      createdAt: String(row.created_at),
    };
  }

  listCheckpoints(sessionId: string): BrainCheckpoint[] {
    if (this.closed) return [];
    const rows = this.db
      .prepare('SELECT * FROM brain_checkpoints WHERE session_id = ? ORDER BY seq DESC')
      .all(sessionId) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: String(row.id),
      sessionId: String(row.session_id),
      turnId: typeof row.turn_id === 'string' && row.turn_id ? row.turn_id : undefined,
      projectId: typeof row.project_id === 'string' && row.project_id ? row.project_id : undefined,
      label: String(row.label),
      files: this.safeJson<CheckpointFileSnapshot[]>(row.files_json, []),
      createdAt: String(row.created_at),
    }));
  }

  updateArtifactHunkStatus(params: {
    sessionId?: string;
    turnId?: string;
    artifactId?: string;
    hunkId: string;
    status: 'pending' | 'accepted' | 'rejected';
    checkpointId?: string;
  }): boolean {
    if (this.closed) return false;
    const rows = params.turnId
      ? (this.db.prepare('SELECT * FROM brain_turns WHERE id = ?').all(params.turnId) as Array<Record<string, unknown>>)
      : params.sessionId
        ? (this.db.prepare('SELECT * FROM brain_turns WHERE session_id = ? ORDER BY seq DESC').all(params.sessionId) as Array<Record<string, unknown>>)
        : (this.db.prepare('SELECT * FROM brain_turns ORDER BY seq DESC LIMIT 40').all() as Array<Record<string, unknown>>);

    for (const row of rows) {
      const turn = this.mapTurnRow(row);
      let modified = false;
      for (const art of turn.artifacts) {
        if (params.artifactId && art.id !== params.artifactId) continue;
        if (!art.diffs) continue;
        for (const diff of art.diffs) {
          if (diff.id === params.hunkId) {
            diff.status = params.status;
            if (params.checkpointId) diff.checkpointId = params.checkpointId;
            modified = true;
          }
        }
      }
      if (modified) {
        this.saveBrainTurn(turn);
        return true;
      }
    }
    return false;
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
      toolCallCount += turn.toolCalls?.length ?? 0;
      if (turn.metrics) {
        totalInputTokens += turn.metrics.inputTokens ?? 0;
        totalOutputTokens += turn.metrics.outputTokens ?? 0;
        totalDurationMs += turn.metrics.durationMs ?? 0;
        if (turn.metrics.provider) providers.add(turn.metrics.provider);
      }
    }

    const estimatedCostUsd = Number(
      ((totalInputTokens * 0.0000015) + (totalOutputTokens * 0.000006)).toFixed(6),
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

  getStreamTurnsCount(): number {
    if (this.closed) return 0;
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM brain_turns').get() as { cnt: number } | undefined;
    return Number(row?.cnt ?? 0);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.db.close();
    } catch {
      // Ignore already-closed sqlite handle
    }
  }
}
