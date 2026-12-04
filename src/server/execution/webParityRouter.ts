import { execFile, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Permission, Repository } from '../../shared/commandCenter';
import type { CommandCenterStore, StoredUser } from '../store';
import { realtimeBus } from '../realtimeBus';
import { runStreamingBrainTurn, type BrainStreamAttachment } from '../brain/llmStream';
import { captureHerdrPaneOutput } from '../integrations/herdr';
import { redactSecrets } from '../security';
import { parseAgentFromKeplerYaml, serializeAgentToKeplerYaml } from '../../shared/agentYaml';
import {
  applyDiffWithCheckpoint,
  cloneRepositoryIntoWorkspace,
  createIsolatedWorktree,
  getDefaultClonesRoot,
  listGitWorktrees,
  removeIsolatedWorktree,
  restoreCheckpointToDisk,
} from './worktreeManager';
import { webPtyManager } from './webPtyManager';

const execFileAsync = promisify(execFile);

interface AuthedReq extends Request {
  autcirUser?: StoredUser;
}

export interface WebParityDeps {
  store: CommandCenterStore;
  requirePerm: (perm: Permission, resourceType: string) => (req: AuthedReq, res: Response, next: NextFunction) => void;
  allowHostWorkspace: boolean;
}

function str(val: unknown, maxLen = 400): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function strArray(val: unknown, maxItems = 40, maxLen = 120): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function resolveConfinedRepoPath(repoRoot: string, relPath: string): string | null {
  if (!relPath || relPath.includes('\0')) return null;
  if (relPath.startsWith('/') || relPath.startsWith('\\') || /^[a-zA-Z]:/.test(relPath)) {
    return null;
  }
  const base = resolve(repoRoot);
  const target = resolve(base, relPath);
  if (target !== base && !target.startsWith(base + sep)) {
    return null;
  }
  return target;
}

export function searchWorkspaceCodebase(
  repoRoot: string,
  query: string,
  maxMatches = 40,
): Array<{ path: string; line: number; text: string }> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const skip = new Set(['node_modules', '.git', 'dist', 'out', 'build', '.next', '.playwright-cli', 'coverage']);
  const hits: Array<{ path: string; line: number; text: string }> = [];

  function walk(dir: string, depth: number): void {
    if (depth > 5 || hits.length >= maxMatches) return;
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (hits.length >= maxMatches) break;
      if (skip.has(name) || name.startsWith('.env')) continue;
      const full = join(dir, name);
      try {
        const st = statSync(full);
        if (st.isDirectory()) {
          walk(full, depth + 1);
          continue;
        }
        if (st.size > 250_000 || /\.(png|jpg|jpeg|gif|webp|ico|woff2?|ttf|sqlite|db|lock|pdf|zip)$/i.test(name)) {
          continue;
        }
        const content = readFileSync(full, 'utf8');
        if (!content.toLowerCase().includes(needle)) continue;
        const rel = relative(repoRoot, full);
        const lines = content.split('\n');
        for (let i = 0; i < lines.length && hits.length < maxMatches; i++) {
          if (lines[i].toLowerCase().includes(needle)) {
            hits.push({ path: rel, line: i + 1, text: lines[i].trim().slice(0, 180) });
          }
        }
      } catch {
        // Ignore unreadable entries
      }
    }
  }

  walk(repoRoot, 0);
  return hits;
}

// Strict allowlist of safe read/test/build commands for Web Terminal fallback (no shell interpolation)
const SAFE_WEB_COMMANDS: Record<string, { bin: string; args: string[]; label: string }> = {
  'git status': { bin: 'git', args: ['status', '--short', '--branch'], label: 'git status' },
  'git log': { bin: 'git', args: ['log', '-n', '12', '--oneline'], label: 'git log' },
  'git diff --stat': { bin: 'git', args: ['diff', '--stat'], label: 'git diff --stat' },
  'git branch': { bin: 'git', args: ['branch', '-a'], label: 'git branch' },
  'node -v': { bin: 'node', args: ['-v'], label: 'node -v' },
  'npm run lint': { bin: 'npm', args: ['run', 'lint'], label: 'npm run lint' },
  'npm run build': { bin: 'npm', args: ['run', 'build'], label: 'npm run build' },
  'ls': { bin: 'ls', args: ['-la'], label: 'ls -la' },
  'pwd': { bin: 'pwd', args: [], label: 'pwd' },
};

export function createWebParityRouter(deps: WebParityDeps): Router {
  const { store, requirePerm, allowHostWorkspace } = deps;
  const router = Router();
  const requireRead = requirePerm('read', 'workspace');

  // 1. Live Server-Sent Events (SSE) Real-Time Event Stream
  router.get('/events/stream', requireRead, (req: AuthedReq, res: Response) => {
    const user = req.autcirUser!;
    realtimeBus.subscribe(user.id, res);
  });

  // 2. Storage & Realtime Health Stats (SQLite WAL telemetry)
  router.get('/storage/stats', requireRead, (_req: AuthedReq, res: Response) => {
    res.json({
      storage: store.getStorageStats(),
      realtime: { connectedClients: realtimeBus.getConnectedCount() },
      llm: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        configuredModelRoutes: store.getState().modelRoutes.filter((r) => r.enabled && r.configured).length,
      },
      hostWorkspaceEnabled: allowHostWorkspace,
    });
  });

  // 3. Real Streaming LLM Central Brain Endpoint (SSE)
  router.post('/brain/stream', requireRead, async (req: AuthedReq, res: Response) => {
    const user = req.autcirUser!;
    const prompt = str(req.body?.prompt, 8000);
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    const sessionId = str(req.body?.sessionId, 80) || `stream-${randomUUID().slice(0, 8)}`;
    const attachments: BrainStreamAttachment[] = Array.isArray(req.body?.attachments)
      ? (req.body.attachments as Array<Record<string, unknown>>)
          .slice(0, 4)
          .map((a) => ({
            name: str(a.name, 120) || 'attachment',
            mimeType: str(a.mimeType, 80) || 'text/plain',
            dataBase64: typeof a.dataBase64 === 'string' ? a.dataBase64.slice(0, 4_000_000) : '',
            sizeBytes: typeof a.sizeBytes === 'number' ? a.sizeBytes : 0,
          }))
          .filter((a) => Boolean(a.dataBase64))
      : [];

    await runStreamingBrainTurn(
      store,
      res,
      {
        sessionId,
        prompt,
        projectId: str(req.body?.projectId, 80) || undefined,
        repositoryId: str(req.body?.repositoryId, 80) || undefined,
        verticalId: str(req.body?.verticalId, 80) || undefined,
        agentId: str(req.body?.agentId, 80) || undefined,
        cliId: str(req.body?.cliId, 60) || undefined,
        mode: req.body?.mode === 'execute' ? 'execute' : 'plan',
        attachments,
      },
      user.email,
    );
  });

  // 4. List, Search, Rename, Pin, Fork, Delete persisted Antigravity sessions & checkpoints
  router.get('/brain/stream/sessions', requireRead, (_req: AuthedReq, res: Response) => {
    res.json({ sessions: store.sqlite.listBrainSessionIds(60) });
  });

  router.get('/brain/stream/search', requireRead, (req: AuthedReq, res: Response) => {
    const q = str(req.query.q, 200);
    res.json({ query: q, sessions: store.sqlite.searchBrainConversations(q, 30) });
  });

  router.get('/brain/stream/sessions/:sessionId/turns', requireRead, (req: AuthedReq, res: Response) => {
    const sessionId = str(req.params.sessionId, 80);
    if (!sessionId) {
      res.status(400).json({ error: 'Invalid sessionId' });
      return;
    }
    res.json({
      turns: store.sqlite.listBrainTurns(sessionId),
      checkpoints: store.sqlite.listCheckpoints(sessionId),
    });
  });

  router.patch('/brain/stream/sessions/:sessionId', requireRead, (req: AuthedReq, res: Response) => {
    const sessionId = str(req.params.sessionId, 80);
    if (!sessionId) {
      res.status(400).json({ error: 'Invalid sessionId' });
      return;
    }
    const patch: { title?: string; pinned?: boolean; archived?: boolean } = {};
    if (typeof req.body?.title === 'string') patch.title = req.body.title.trim().slice(0, 120);
    if (typeof req.body?.pinned === 'boolean') patch.pinned = req.body.pinned;
    if (typeof req.body?.archived === 'boolean') patch.archived = req.body.archived;
    store.sqlite.upsertConversationMeta(sessionId, patch);
    const bs = store.getState().brainSessions.find((s) => s.id === sessionId);
    if (bs && patch.title) {
      bs.title = patch.title;
      store.save();
    }
    realtimeBus.publish('brain:updated', sessionId);
    res.json({ ok: true, sessionId, ...patch });
  });

  router.delete('/brain/stream/sessions/:sessionId', requireRead, (req: AuthedReq, res: Response) => {
    const sessionId = str(req.params.sessionId, 80);
    if (!sessionId) {
      res.status(400).json({ error: 'Invalid sessionId' });
      return;
    }
    store.sqlite.deleteConversation(sessionId);
    const state = store.getState();
    const idx = state.brainSessions.findIndex((s) => s.id === sessionId);
    if (idx !== -1) {
      state.brainSessions.splice(idx, 1);
      store.save();
    }
    realtimeBus.publish('brain:updated', sessionId);
    res.json({ ok: true, deletedSessionId: sessionId });
  });

  router.post('/brain/stream/sessions/:sessionId/fork', requireRead, (req: AuthedReq, res: Response) => {
    const sourceSessionId = str(req.params.sessionId, 80);
    if (!sourceSessionId) {
      res.status(400).json({ error: 'Invalid sessionId' });
      return;
    }
    const newSessionId = `stream-${randomUUID().slice(0, 8)}`;
    const title = str(req.body?.title, 120) || 'Forked conversation';
    const copied = store.sqlite.forkConversation(sourceSessionId, newSessionId, title);
    realtimeBus.publish('brain:updated', newSessionId);
    res.status(201).json({ ok: true, sessionId: newSessionId, title, copiedTurns: copied });
  });

  router.get('/brain/stream/sessions/:sessionId/checkpoints', requireRead, (req: AuthedReq, res: Response) => {
    const sessionId = str(req.params.sessionId, 80);
    if (!sessionId) {
      res.status(400).json({ error: 'Invalid sessionId' });
      return;
    }
    res.json({ checkpoints: store.sqlite.listCheckpoints(sessionId) });
  });

  router.post(
    '/brain/stream/checkpoints/:checkpointId/restore',
    requirePerm('runs:manage', 'workspace_file'),
    (req: AuthedReq, res: Response) => {
      if (!allowHostWorkspace) {
        res.status(403).json({ error: 'Host workspace rewind disabled.' });
        return;
      }
      const user = req.autcirUser!;
      const checkpointId = str(req.params.checkpointId, 80);
      const cp = store.sqlite.getCheckpoint(checkpointId);
      if (!cp) {
        res.status(404).json({ error: 'Checkpoint not found.' });
        return;
      }
      const found = getProjectRepoRoot(str(req.body?.projectId, 80) || cp.projectId || undefined);
      if (!found) {
        res.status(409).json({ error: 'Attach a local checkout before restoring checkpoints.' });
        return;
      }
      const result = restoreCheckpointToDisk({
        sqlite: store.sqlite,
        repoRoot: found.root,
        checkpointId,
        truncateThread: Boolean(req.body?.truncateThread),
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'workspace:checkpoint_restore',
        resourceType: 'workspace_file',
        resourceId: checkpointId,
        outcome: 'success',
        details: `Rewound ${result.restoredFiles.join(', ')} (truncated ${result.truncatedTurns} turns)`,
      });
      realtimeBus.publish('workspace:updated', checkpointId);
      realtimeBus.publish('brain:updated', cp.sessionId);
      res.json({
        ok: true,
        restoredFiles: result.restoredFiles,
        truncatedTurns: result.truncatedTurns,
        checkpoint: result.checkpoint,
      });
    },
  );

  // 5. 1-Click Attach Current Local Workspace Checkout to Active Project (fixes 409 Herdr blocker!)
  router.post(
    '/workspace/attach-current',
    requirePerm('projects:write', 'repository'),
    (req: AuthedReq, res: Response) => {
      if (!allowHostWorkspace) {
        res.status(403).json({ error: 'Host workspace attach is available on local Kepler server.' });
        return;
      }
      const user = req.autcirUser!;
      const state = store.getState();
      const projectId = str(req.body?.projectId, 80) || state.projects[0]?.id;
      const project = state.projects.find((p) => p.id === projectId);
      if (!project) {
        res.status(404).json({ error: 'Create or select a project before attaching a local checkout.' });
        return;
      }

      const requestedPath = str(req.body?.localPath, 500);
      const targetDir = requestedPath ? resolve(requestedPath) : resolve(process.cwd());
      if (!existsSync(targetDir) || !statSync(targetDir).isDirectory()) {
        res.status(400).json({ error: `Local directory does not exist: ${targetDir}` });
        return;
      }

      let defaultBranch = 'main';
      try {
        defaultBranch =
          execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
            cwd: targetDir,
            encoding: 'utf8',
            timeout: 2000,
          }).trim() || 'main';
      } catch {
        // Non-git workspace directory is fine
      }

      const folderName = basename(targetDir).replace(/[^a-zA-Z0-9._-]/g, '-') || 'workspace';
      const fullName = `local/${folderName}`;
      const existing = state.repositories.find(
        (r) => r.projectId === project.id && (r.localPath === targetDir || r.fullName === fullName),
      );
      if (existing) {
        existing.localPath = targetDir;
        existing.defaultBranch = defaultBranch;
        existing.syncStatus = 'synced';
        existing.lastSyncedAt = new Date().toISOString();
        store.save();
        res.json({ repository: existing, attached: true });
        return;
      }

      const now = new Date().toISOString();
      const repo: Repository = {
        id: `repo-${randomUUID().slice(0, 8)}`,
        projectId: project.id,
        provider: 'local',
        owner: 'local',
        name: folderName,
        fullName,
        defaultBranch,
        visibility: 'private',
        url: `file://${targetDir}`,
        localPath: targetDir,
        syncStatus: 'synced',
        lastSyncedAt: now,
        snapshot: null,
        createdAt: now,
        updatedAt: now,
      };
      state.repositories.unshift(repo);
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'repository:attach_local',
        resourceType: 'repository',
        resourceId: repo.id,
        outcome: 'success',
        details: `Attached local workspace ${repo.fullName} (${targetDir}) to project ${project.name}`,
      });
      res.status(201).json({ repository: repo, attached: true });
    },
  );

  // Helper to resolve project's attached local repo root
  function getProjectRepoRoot(projectId?: string, repositoryId?: string): { root: string; repo: Repository } | null {
    const state = store.getState();
    const repo = repositoryId
      ? state.repositories.find((r) => r.id === repositoryId && r.localPath)
      : state.repositories.find((r) => (!projectId || r.projectId === projectId) && r.localPath) ??
        state.repositories.find((r) => r.localPath);
    if (!repo?.localPath || !existsSync(resolve(repo.localPath))) return null;
    return { root: resolve(repo.localPath), repo };
  }

  // 6. Web-Parity File Explorer (strictly path-confined inside attached local checkout)
  router.get('/workspace/files', requireRead, (req: AuthedReq, res: Response) => {
    if (!allowHostWorkspace) {
      res.status(403).json({ error: 'Host workspace access disabled.' });
      return;
    }
    const found = getProjectRepoRoot(str(req.query.projectId, 80) || undefined, str(req.query.repositoryId, 80) || undefined);
    if (!found) {
      res.json({ attached: false, files: [] });
      return;
    }
    const skip = new Set(['node_modules', '.git', 'dist', 'out', '.playwright-cli', 'coverage']);
    const files: Array<{ path: string; size: number }> = [];
    function walk(dir: string, depth: number): void {
      if (depth > 4 || files.length >= 250) return;
      let entries: string[];
      try {
        entries = readdirSync(dir);
      } catch {
        return;
      }
      for (const name of entries) {
        if (files.length >= 250) break;
        if (skip.has(name) || name.startsWith('.env')) continue;
        const full = join(dir, name);
        try {
          const st = statSync(full);
          if (st.isDirectory()) walk(full, depth + 1);
          else files.push({ path: relative(found!.root, full), size: st.size });
        } catch {
          // Ignore unreadable
        }
      }
    }
    walk(found.root, 0);
    res.json({ attached: true, repoFullName: found.repo.fullName, files });
  });

  // 7. Web-Parity File Reader (strictly path-confined)
  router.get('/workspace/file', requireRead, (req: AuthedReq, res: Response) => {
    if (!allowHostWorkspace) {
      res.status(403).json({ error: 'Host workspace access disabled.' });
      return;
    }
    const relPath = str(req.query.path, 400);
    if (!relPath || relPath.includes('.env')) {
      res.status(400).json({ error: 'Invalid file path.' });
      return;
    }
    const found = getProjectRepoRoot(str(req.query.projectId, 80) || undefined, str(req.query.repositoryId, 80) || undefined);
    if (!found) {
      res.status(409).json({ error: 'No local checkout attached to this project.' });
      return;
    }
    const safeTarget = resolveConfinedRepoPath(found.root, relPath);
    if (!safeTarget || !existsSync(safeTarget) || !statSync(safeTarget).isFile()) {
      res.status(404).json({ error: 'File not found inside attached workspace.' });
      return;
    }
    const content = readFileSync(safeTarget, 'utf8').slice(0, 120_000);
    res.json({ path: relPath, content });
  });

  // 7B. Web-Parity File Save (strictly path-confined, rejects .env, audited)
  router.put(
    '/workspace/file',
    requirePerm('runs:manage', 'workspace_file'),
    (req: AuthedReq, res: Response) => {
      if (!allowHostWorkspace) {
        res.status(403).json({ error: 'Host workspace edits disabled.' });
        return;
      }
      const user = req.autcirUser!;
      const relPath = str(req.body?.path, 400);
      const content = typeof req.body?.content === 'string' ? req.body.content : null;
      if (!relPath || relPath.includes('.env') || content === null) {
        res.status(400).json({ error: 'Valid relative file path and content are required.' });
        return;
      }
      if (Buffer.byteLength(content, 'utf8') > 512 * 1024) {
        res.status(413).json({ error: 'File exceeds maximum Web Editor size (512 KB).' });
        return;
      }
      const found = getProjectRepoRoot(str(req.body?.projectId, 80) || undefined, str(req.body?.repositoryId, 80) || undefined);
      if (!found) {
        res.status(409).json({ error: 'Attach a local checkout before saving files.' });
        return;
      }
      const safeTarget = resolveConfinedRepoPath(found.root, relPath);
      if (!safeTarget) {
        res.status(400).json({ error: 'Target path escaped attached workspace boundary.' });
        return;
      }
      writeFileSync(safeTarget, content, 'utf8');
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'workspace:save_file',
        resourceType: 'workspace_file',
        resourceId: relPath,
        outcome: 'success',
        details: `Saved ${relPath} (${Buffer.byteLength(content, 'utf8')} bytes) in ${found.repo.fullName}`,
      });
      realtimeBus.publish('workspace:updated', relPath);
      res.json({ ok: true, path: relPath, bytes: Buffer.byteLength(content, 'utf8') });
    },
  );

  // 7C. Web-Parity Codebase Search (strictly path-confined)
  router.get('/workspace/search', requireRead, (req: AuthedReq, res: Response) => {
    if (!allowHostWorkspace) {
      res.status(403).json({ error: 'Host workspace access disabled.' });
      return;
    }
    const q = str(req.query.q, 240);
    if (!q) {
      res.json({ matches: [] });
      return;
    }
    const found = getProjectRepoRoot(str(req.query.projectId, 80) || undefined, str(req.query.repositoryId, 80) || undefined);
    if (!found) {
      res.status(409).json({ error: 'Attach a local checkout before searching files.' });
      return;
    }
    const matches = searchWorkspaceCodebase(found.root, q, 40);
    res.json({ query: q, matches });
  });

  // 8. Apply Accepted Diff Hunk with Automatic Time-Travel Checkpoint (path-confined + audited)
  router.post(
    '/workspace/file/apply-diff',
    requirePerm('runs:manage', 'workspace_file'),
    (req: AuthedReq, res: Response) => {
      if (!allowHostWorkspace) {
        res.status(403).json({ error: 'Host workspace edits disabled.' });
        return;
      }
      const user = req.autcirUser!;
      const relPath = str(req.body?.filePath, 400);
      const before = typeof req.body?.before === 'string' ? req.body.before : '';
      const after = typeof req.body?.after === 'string' ? req.body.after : '';
      const projectId = str(req.body?.projectId, 80) || undefined;
      const found = getProjectRepoRoot(projectId, str(req.body?.repositoryId, 80) || undefined);
      if (!found) {
        res.status(409).json({ error: 'Attach a local checkout before applying diff hunks.' });
        return;
      }
      const result = applyDiffWithCheckpoint({
        sqlite: store.sqlite,
        repoRoot: found.root,
        filePath: relPath,
        before,
        after,
        sessionId: str(req.body?.sessionId, 80) || undefined,
        turnId: str(req.body?.turnId, 80) || undefined,
        projectId: projectId ?? found.repo.projectId,
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'workspace:apply_diff',
        resourceType: 'workspace_file',
        resourceId: relPath,
        outcome: 'success',
        details: `Applied diff hunk to ${relPath} (checkpoint ${result.checkpointId})`,
      });
      realtimeBus.publish('workspace:updated', relPath);
      res.json({ ok: true, filePath: result.filePath, checkpointId: result.checkpointId });
    },
  );

  // 8B. Isolated Git Worktrees for Parallel Multi-Agent Execution
  router.get('/workspace/worktrees', requireRead, (req: AuthedReq, res: Response) => {
    if (!allowHostWorkspace) {
      res.status(403).json({ error: 'Host workspace access disabled.' });
      return;
    }
    const found = getProjectRepoRoot(str(req.query.projectId, 80) || undefined);
    if (!found) {
      res.json({ attached: false, worktrees: [] });
      return;
    }
    res.json({ attached: true, repoFullName: found.repo.fullName, worktrees: listGitWorktrees(found.root) });
  });

  router.post(
    '/workspace/worktrees',
    requirePerm('runs:manage', 'workspace_file'),
    (req: AuthedReq, res: Response) => {
      if (!allowHostWorkspace) {
        res.status(403).json({ error: 'Host workspace edits disabled.' });
        return;
      }
      const user = req.autcirUser!;
      const branch = str(req.body?.branch, 80);
      const found = getProjectRepoRoot(str(req.body?.projectId, 80) || undefined);
      if (!found) {
        res.status(409).json({ error: 'Attach a local git checkout before creating isolated worktrees.' });
        return;
      }
      const created = createIsolatedWorktree(found.root, branch);
      if (!created.ok) {
        res.status(400).json({ error: created.error });
        return;
      }
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'workspace:worktree_create',
        resourceType: 'repository',
        resourceId: found.repo.id,
        outcome: 'success',
        details: `Created isolated git worktree on branch ${created.worktree.branch}`,
      });
      realtimeBus.publish('workspace:updated', found.repo.id);
      res.status(201).json({ ok: true, worktree: created.worktree });
    },
  );

  router.delete(
    '/workspace/worktrees',
    requirePerm('runs:manage', 'workspace_file'),
    (req: AuthedReq, res: Response) => {
      if (!allowHostWorkspace) {
        res.status(403).json({ error: 'Host workspace edits disabled.' });
        return;
      }
      const worktreePath = str(req.body?.path ?? req.query.path, 400);
      const found = getProjectRepoRoot(str(req.body?.projectId ?? req.query.projectId, 80) || undefined);
      if (!found || !worktreePath) {
        res.status(400).json({ error: 'Valid project checkout and worktree path are required.' });
        return;
      }
      const removed = removeIsolatedWorktree(found.root, worktreePath);
      if (!removed.ok) {
        res.status(400).json({ error: removed.error });
        return;
      }
      realtimeBus.publish('workspace:updated', found.repo.id);
      res.json({ ok: true });
    },
  );

  // 8C. 1-Click Safe HTTPS GitHub/GitLab Clone & Attach to Workspace Project
  router.post(
    '/workspace/clone-github',
    requirePerm('projects:write', 'repository'),
    async (req: AuthedReq, res: Response) => {
      if (!allowHostWorkspace) {
        res.status(403).json({ error: 'Host workspace cloning disabled.' });
        return;
      }
      const user = req.autcirUser!;
      const repoUrl = str(req.body?.url, 300);
      const state = store.getState();
      const projectId = str(req.body?.projectId, 80) || state.projects[0]?.id;
      const project = state.projects.find((p) => p.id === projectId);
      if (!project) {
        res.status(404).json({ error: 'Create or select a workspace project first.' });
        return;
      }
      const cloned = await cloneRepositoryIntoWorkspace(getDefaultClonesRoot(), repoUrl);
      if (!cloned.ok) {
        res.status(400).json({ error: cloned.error });
        return;
      }
      const now = new Date().toISOString();
      let repo = state.repositories.find(
        (r) => r.projectId === project.id && (r.fullName === cloned.fullName || r.localPath === cloned.localPath),
      );
      if (repo) {
        repo.localPath = cloned.localPath;
        repo.defaultBranch = cloned.defaultBranch;
        repo.syncStatus = 'synced';
        repo.lastSyncedAt = now;
        repo.updatedAt = now;
      } else {
        repo = {
          id: `repo-${randomUUID().slice(0, 8)}`,
          projectId: project.id,
          provider: 'github',
          owner: cloned.owner,
          name: cloned.repoName,
          fullName: cloned.fullName,
          defaultBranch: cloned.defaultBranch,
          visibility: 'public',
          url: `https://github.com/${cloned.fullName}`,
          localPath: cloned.localPath,
          syncStatus: 'synced',
          lastSyncedAt: now,
          snapshot: null,
          createdAt: now,
          updatedAt: now,
        };
        state.repositories.unshift(repo);
      }
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'repository:clone_github',
        resourceType: 'repository',
        resourceId: repo.id,
        outcome: 'success',
        details: `Cloned ${cloned.fullName} into workspace project ${project.name}`,
      });
      realtimeBus.publish('workspace:updated', repo.id);
      res.status(201).json({ ok: true, repository: repo });
    },
  );

  // 8D. Real Live Interactive Web Terminal (PTY / SSE Stream)
  router.get('/workspace/pty/sessions', requireRead, (_req: AuthedReq, res: Response) => {
    res.json({ sessions: webPtyManager.listSessions() });
  });

  router.post(
    '/workspace/pty/sessions',
    requirePerm('runs:manage', 'workspace_shell'),
    (req: AuthedReq, res: Response) => {
      if (!allowHostWorkspace) {
        res.status(403).json({ error: 'Host workspace terminal disabled.' });
        return;
      }
      const found = getProjectRepoRoot(str(req.body?.projectId, 80) || undefined);
      const cwd = found?.root ?? resolve(process.cwd());
      const cols = typeof req.body?.cols === 'number' ? req.body.cols : 100;
      const rows = typeof req.body?.rows === 'number' ? req.body.rows : 24;
      const created = webPtyManager.createSession(cwd, cols, rows);
      if (!created.ok) {
        res.status(400).json({ error: created.error });
        return;
      }
      res.status(201).json({ ok: true, session: created.session });
    },
  );

  router.get('/workspace/pty/sessions/:id/stream', requireRead, (req: AuthedReq, res: Response) => {
    const id = str(req.params.id, 60);
    if (!webPtyManager.subscribeSse(id, res)) {
      res.status(404).json({ error: 'Terminal session not found.' });
    }
  });

  router.post(
    '/workspace/pty/sessions/:id/input',
    requirePerm('runs:manage', 'workspace_shell'),
    (req: AuthedReq, res: Response) => {
      const id = str(req.params.id, 60);
      const data = typeof req.body?.data === 'string' ? req.body.data : '';
      if (!webPtyManager.writeInput(id, data)) {
        res.status(404).json({ error: 'Terminal session is closed or not found.' });
        return;
      }
      res.json({ ok: true });
    },
  );

  router.post(
    '/workspace/pty/sessions/:id/resize',
    requirePerm('runs:manage', 'workspace_shell'),
    (req: AuthedReq, res: Response) => {
      const id = str(req.params.id, 60);
      const cols = typeof req.body?.cols === 'number' ? req.body.cols : 100;
      const rows = typeof req.body?.rows === 'number' ? req.body.rows : 24;
      webPtyManager.resize(id, cols, rows);
      res.json({ ok: true });
    },
  );

  router.delete(
    '/workspace/pty/sessions/:id',
    requirePerm('runs:manage', 'workspace_shell'),
    (req: AuthedReq, res: Response) => {
      const id = str(req.params.id, 60);
      webPtyManager.closeSession(id);
      res.json({ ok: true });
    },
  );

  // 9. Real Git Status & Unified Diff (Web + Electron parity, no shell interpolation)
  router.get('/workspace/git-diff', requireRead, (req: AuthedReq, res: Response) => {
    if (!allowHostWorkspace) {
      res.status(403).json({ error: 'Host workspace access disabled.' });
      return;
    }
    const found = getProjectRepoRoot(str(req.query.projectId, 80) || undefined, str(req.query.repositoryId, 80) || undefined);
    if (!found) {
      res.json({ attached: false, branch: 'unattached', status: '', diff: '' });
      return;
    }
    try {
      const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
        cwd: found.root,
        encoding: 'utf8',
        timeout: 2500,
      }).trim();
      const status = execFileSync('git', ['status', '--short'], {
        cwd: found.root,
        encoding: 'utf8',
        timeout: 2500,
      }).trim();
      const diff = execFileSync('git', ['diff', '--unified=3'], {
        cwd: found.root,
        encoding: 'utf8',
        timeout: 3500,
      }).slice(0, 60_000);
      res.json({ attached: true, repoFullName: found.repo.fullName, branch, status, diff });
    } catch (err) {
      res.json({
        attached: true,
        repoFullName: found.repo.fullName,
        branch: 'local',
        status: '',
        diff: '',
        note: err instanceof Error ? err.message : 'Directory is not a git repository',
      });
    }
  });

  // 10. Safe Web Terminal Command Runner (strict allowlist, zero shell interpolation)
  router.post(
    '/workspace/shell/exec',
    requirePerm('runs:manage', 'workspace_shell'),
    async (req: AuthedReq, res: Response) => {
      if (!allowHostWorkspace) {
        res.status(403).json({ error: 'Host workspace shell disabled.' });
        return;
      }
      const cmdKey = str(req.body?.command, 80).toLowerCase();
      const spec = SAFE_WEB_COMMANDS[cmdKey];
      if (!spec) {
        res.status(400).json({
          error: `Unsupported web command "${cmdKey}". Allowed: ${Object.keys(SAFE_WEB_COMMANDS).join(', ')}`,
          allowedCommands: Object.keys(SAFE_WEB_COMMANDS),
        });
        return;
      }
      const found = getProjectRepoRoot(str(req.body?.projectId, 80) || undefined);
      const cwd = found?.root ?? resolve(process.cwd());
      const started = Date.now();
      try {
        const { stdout, stderr } = await execFileAsync(spec.bin, spec.args, {
          cwd,
          timeout: 20_000,
          maxBuffer: 512 * 1024,
        });
        res.json({
          ok: true,
          command: spec.label,
          cwd: basename(cwd),
          durationMs: Date.now() - started,
          stdout: redactSecrets(stdout),
          stderr: redactSecrets(stderr),
        });
      } catch (err) {
        const e = err as { stdout?: string; stderr?: string; message?: string; code?: number };
        res.json({
          ok: false,
          command: spec.label,
          cwd: basename(cwd),
          durationMs: Date.now() - started,
          stdout: redactSecrets(e.stdout ?? ''),
          stderr: redactSecrets(e.stderr ?? e.message ?? 'Command failed'),
          exitCode: typeof e.code === 'number' ? e.code : 1,
        });
      }
    },
  );

  // 11. Full Custom Agent CRUD (Update + Delete + Per-Agent Skills & MCP Assignment)
  router.patch(
    '/agents/:id',
    requirePerm('runs:manage', 'agent'),
    (req: AuthedReq, res: Response) => {
      const user = req.autcirUser!;
      const state = store.getState();
      const agent = state.agents.find((a) => a.id === str(req.params.id, 80));
      if (!agent) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }
      if (req.body?.name !== undefined) {
        const name = str(req.body.name, 100);
        if (name.length >= 2) agent.name = name;
      }
      if (req.body?.model !== undefined) {
        const model = str(req.body.model, 120);
        if (model) agent.model = model;
      }
      if (req.body?.systemPrompt !== undefined) {
        agent.systemPrompt = str(req.body.systemPrompt, 4000);
      }
      if (Array.isArray(req.body?.assignedVerticalIds)) {
        agent.assignedVerticalIds = strArray(req.body.assignedVerticalIds, 20, 60);
      }
      if (Array.isArray(req.body?.assignedSkillSlugs)) {
        agent.assignedSkillSlugs = strArray(req.body.assignedSkillSlugs, 40, 80);
      }
      if (Array.isArray(req.body?.assignedMcpServerIds)) {
        agent.assignedMcpServerIds = strArray(req.body.assignedMcpServerIds, 20, 80);
      }
      if (Array.isArray(req.body?.capabilities)) {
        agent.capabilities = strArray(req.body.capabilities, 20, 80);
      }
      if (Array.isArray(req.body?.supportedTools)) {
        agent.supportedTools = strArray(req.body.supportedTools, 30, 80);
      }
      if (Array.isArray(req.body?.projectPermissions)) {
        agent.projectPermissions = strArray(req.body.projectPermissions, 30, 80);
      }
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'agent:update',
        resourceType: 'agent',
        resourceId: agent.id,
        outcome: 'success',
        details: `Updated agent "${agent.name}" (skills: ${agent.assignedSkillSlugs?.length ?? 0}, mcp: ${agent.assignedMcpServerIds?.length ?? 0})`,
      });
      realtimeBus.publish('agent:updated', agent.id);
      res.json({ agent });
    },
  );

  router.delete(
    '/agents/:id',
    requirePerm('runs:manage', 'agent'),
    (req: AuthedReq, res: Response) => {
      const user = req.autcirUser!;
      const state = store.getState();
      const idx = state.agents.findIndex((a) => a.id === str(req.params.id, 80));
      if (idx === -1) {
        res.status(404).json({ error: 'Agent not found' });
        return;
      }
      const [removed] = state.agents.splice(idx, 1);
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'agent:delete',
        resourceType: 'agent',
        resourceId: removed.id,
        outcome: 'success',
        details: `Deleted agent "${removed.name}"`,
      });
      realtimeBus.publish('agent:updated', removed.id);
      res.json({ ok: true, deletedId: removed.id });
    },
  );

  // 11B. Portable Open-Source Agent Personas (kepler.yaml Export / Import)
  router.get('/agents/:id/export-yaml', requireRead, (req: AuthedReq, res: Response) => {
    const state = store.getState();
    const agent = state.agents.find((a) => a.id === str(req.params.id, 80));
    if (!agent) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    const yaml = serializeAgentToKeplerYaml(agent, state.verticals);
    const filename = `${agent.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agent'}.kepler.yaml`;
    res.json({ filename, yaml });
  });

  router.post(
    '/agents/import-yaml',
    requirePerm('runs:manage', 'agent'),
    (req: AuthedReq, res: Response) => {
      const user = req.autcirUser!;
      const yamlText = typeof req.body?.yaml === 'string' ? req.body.yaml : '';
      const parsed = parseAgentFromKeplerYaml(yamlText);
      if (!parsed.ok) {
        res.status(400).json({ error: parsed.error });
        return;
      }
      const state = store.getState();
      const verticalIds = parsed.agent.assignedVerticalCodes
        .map((code) => state.verticals.find((v) => v.code === code || v.id === code)?.id)
        .filter((id): id is string => Boolean(id));
      const now = new Date().toISOString();
      const created = {
        id: `agent-${randomUUID().slice(0, 8)}`,
        name: parsed.agent.name,
        type: parsed.agent.type,
        provider: 'herdr' as const,
        adapterStatus: 'connected' as const,
        model: parsed.agent.model,
        capabilities: parsed.agent.capabilities,
        supportedTools: parsed.agent.supportedTools,
        assignedVerticalIds: verticalIds,
        assignedSkillSlugs: parsed.agent.assignedSkillSlugs,
        assignedMcpServerIds: parsed.agent.assignedMcpServerIds,
        systemPrompt: parsed.agent.systemPrompt,
        projectPermissions: state.projects.map((p) => p.id),
        repositoryPermissions: state.repositories.map((r) => r.id),
        availability: 'available' as const,
        usage: {
          totalTokens: 0,
          totalInputTokens: 0,
          totalOutputTokens: 0,
        },
        status: 'idle' as const,
        totalCostUsd: 0,
        totalRuns: 0,
        createdAt: now,
        updatedAt: now,
      };
      state.agents.unshift(created);
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'agent:import_yaml',
        resourceType: 'agent',
        resourceId: created.id,
        outcome: 'success',
        details: `Imported kepler.yaml persona "${created.name}" (${created.type})`,
      });
      realtimeBus.publish('agent:updated', created.id);
      res.status(201).json({ agent: created });
    },
  );

  // 12. Delete Custom Vertical (non-core only)
  router.delete(
    '/verticals/:id',
    requirePerm('governance:write', 'vertical'),
    (req: AuthedReq, res: Response) => {
      const user = req.autcirUser!;
      const state = store.getState();
      const idx = state.verticals.findIndex((v) => v.id === str(req.params.id, 80));
      if (idx === -1) {
        res.status(404).json({ error: 'Vertical not found' });
        return;
      }
      const target = state.verticals[idx];
      if (target.isCore) {
        res.status(409).json({ error: 'Core engineering verticals cannot be deleted; pause or edit them instead.' });
        return;
      }
      state.verticals.splice(idx, 1);
      delete state.verticalCliBindings[target.id];
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'vertical:delete',
        resourceType: 'vertical',
        resourceId: target.id,
        outcome: 'success',
        details: `Deleted custom vertical ${target.code} ${target.name}`,
      });
      res.json({ ok: true, deletedId: target.id });
    },
  );

  // 13. Live Background Herdr PTY Output Streamer (publishes herdr:pty via SSE whenever pane output changes)
  if (allowHostWorkspace) {
    const lastSeenLines = new Map<string, string>();
    const ptyInterval = setInterval(() => {
      if (realtimeBus.getConnectedCount() === 0) return;
      const state = store.getState();
      const liveSessions = state.herdrSessions.filter(
        (s) => s.state === 'running' || s.state === 'idle' || s.state === 'awaiting_input',
      );
      if (liveSessions.length === 0) return;
      for (const session of liveSessions.slice(0, 4)) {
        try {
          const cap = captureHerdrPaneOutput(session.paneId);
          if (!cap.ok || !Array.isArray(cap.lines) || cap.lines.length === 0) continue;
          const tailLines = cap.lines.slice(-40);
          const fingerprint = `${cap.lines.length}:${tailLines.slice(-4).join('\n')}`;
          if (lastSeenLines.get(session.id) === fingerprint) continue;
          lastSeenLines.set(session.id, fingerprint);
          const ts = new Date().toISOString();
          session.terminalBuffer = tailLines.map((text: string, idx: number) => ({
            id: `pty-${Date.now()}-${idx}`,
            timestamp: ts,
            stream: 'stdout',
            text: redactSecrets(text),
          }));
          if (cap.stateHint) session.state = cap.stateHint;
          session.updatedAt = ts;
          realtimeBus.publish('herdr:pty', session.id, {
            paneId: session.paneId,
            lineCount: tailLines.length,
          });
        } catch {
          // Ignore transient Herdr capture error
        }
      }
    }, 3000);
    ptyInterval.unref?.();
  }

  return router;
}
