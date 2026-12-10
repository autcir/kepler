import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import express, { type Router } from 'express';
import type {
  AgentRun,
  CollaborationArtifact,
  CollaborationArtifactKind,
  MemoryEntry,
  Repository,
  SchedulerConfig,
} from '../../shared/commandCenter';
import { runAutomatedPlanReview } from '../execution/review';
import {
  DEFAULT_SCHEDULER_CONFIG,
  selectReadyStepsToSchedule,
} from '../execution/scheduler';
import {
  cleanupIsolatedWorkspace,
  createIsolatedWorkspace,
  inspectWorkspaceDiff,
} from '../execution/workspace';
import { createGitHubPullRequest } from '../integrations/github';
import { realtimeBus } from '../realtimeBus';
import {
  type AuthedRequest,
  nowIso,
  paramStr,
  type RouterHelpers,
  str,
  strArr,
} from '../routerHelpers';
import { selfApprovalBlocked } from '../security';
import type { CommandCenterStore } from '../store';
import { answerIntelligenceQuestion, indexLocalRepository } from './indexer';

export function createPhase9Router(
  store: CommandCenterStore,
  helpers: RouterHelpers,
): Router {
  const router = express.Router();
  const { requirePerm, canAccessProjectId, denyProjectAccess } = helpers;
  let schedulerConfig: SchedulerConfig = { ...DEFAULT_SCHEDULER_CONFIG };

  router.get(
    '/projects/:id/intelligence',
    requirePerm('read', 'project_intelligence'),
    (req: AuthedRequest, res) => {
      const user = req.autcirUser!;
      const projectId = paramStr(req.params.id);
      const project = store.getState().projects.find((p) => p.id === projectId);
      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }
      if (!canAccessProjectId(user, projectId)) {
        denyProjectAccess(user, res, 'project', projectId, projectId);
        return;
      }

      const repositories = store
        .getState()
        .repositories.filter((r) => r.projectId === projectId)
        .map((r) => ({
          id: r.id,
          fullName: r.fullName,
          provider: r.provider === 'local' ? ('local' as const) : ('github' as const),
          localPath: r.localPath,
          defaultBranch: r.defaultBranch,
          indexStatus: r.indexStatus ?? 'unindexed',
          lastIndexedAt: r.lastIndexedAt,
          indexedCommitSha: r.indexedCommitSha,
        }));
      const indexes = store.getState().projectIndexes.filter((idx) => idx.projectId === projectId);

      const techMap = new Map<string, (typeof indexes)[number]['technologies'][number]>();
      for (const idx of indexes) {
        for (const t of idx.technologies) {
          techMap.set(t.name, t);
        }
      }

      res.json({
        project: { id: project.id, key: project.key, name: project.name },
        repositories,
        indexes,
        summary: {
          indexedRepositoryCount: indexes.length,
          totalFilesIndexed: indexes.reduce((s, i) => s + i.filesIndexed, 0),
          totalSymbols: indexes.reduce((s, i) => s + i.symbolCount, 0),
          totalApiEndpoints: indexes.reduce((s, i) => s + i.apiCatalog.length, 0),
          totalDatabaseSchemas: indexes.reduce((s, i) => s + i.databaseCatalog.length, 0),
          totalTestSuites: indexes.reduce((s, i) => s + i.testCatalog.length, 0),
          totalDebtFindings: indexes.reduce((s, i) => s + i.technicalDebtFindings.length, 0),
          totalSecurityFindings: indexes.reduce((s, i) => s + i.securityFindings.length, 0),
          technologies: Array.from(techMap.values()),
        },
      });
    },
  );

  router.post(
    '/repositories/attach-local',
    requirePerm('projects:write', 'repository'),
    (req: AuthedRequest, res) => {
      const user = req.autcirUser!;
      const projectId = str(req.body?.projectId, 80);
      const project = store.getState().projects.find((p) => p.id === projectId);
      if (!project) {
        res.status(404).json({ error: 'Project not found' });
        return;
      }
      if (!canAccessProjectId(user, projectId)) {
        denyProjectAccess(user, res, 'project', projectId, projectId);
        return;
      }

      const rawPath = req.body?.useWorkspaceRoot
        ? resolve(process.cwd())
        : resolve(str(req.body?.localPath, 500) || process.cwd());
      if (!existsSync(rawPath)) {
        res.status(400).json({ error: 'Local directory does not exist on disk.' });
        return;
      }

      const state = store.getState();
      const existing = state.repositories.find(
        (r) => r.projectId === projectId && r.localPath && resolve(r.localPath) === rawPath,
      );
      if (existing) {
        res.status(200).json({ repository: existing, alreadyAttached: true });
        return;
      }

      const name = str(req.body?.name, 100) || basename(rawPath) || 'workspace';
      const ts = nowIso();
      const repo: Repository = {
        id: `rep-${randomUUID().slice(0, 8)}`,
        projectId,
        fullName: `local/${name}`,
        name,
        provider: 'local',
        defaultBranch: 'main',
        url: `file://${rawPath}`,
        localPath: rawPath,
        syncStatus: 'synced',
        indexStatus: 'unindexed',
        lastSyncedAt: ts,
        createdAt: ts,
        updatedAt: ts,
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
        details: `Attached local checkout ${repo.fullName}`,
      });
      realtimeBus.publish('repositories:updated', projectId);
      res.status(201).json({ repository: repo });
    },
  );

  router.post(
    '/repositories/:id/index',
    requirePerm('projects:write', 'repository'),
    (req: AuthedRequest, res) => {
      const user = req.autcirUser!;
      const repoId = paramStr(req.params.id);
      const state = store.getState();
      const repo = state.repositories.find((r) => r.id === repoId);
      if (!repo) {
        res.status(404).json({ error: 'Repository not found' });
        return;
      }
      if (!canAccessProjectId(user, repo.projectId)) {
        denyProjectAccess(user, res, 'repository', repo.id, repo.projectId);
        return;
      }

      const excludePatterns = Array.isArray(req.body?.excludePatterns)
        ? strArr(req.body.excludePatterns, 20, 120)
        : [];
      const idx = indexLocalRepository({
        repository: repo,
        projectId: repo.projectId,
        excludePatterns,
      });

      const existingIdx = state.projectIndexes.findIndex((i) => i.repositoryId === repo.id);
      if (existingIdx === -1) state.projectIndexes.unshift(idx);
      else state.projectIndexes[existingIdx] = idx;

      repo.indexStatus = 'indexed';
      repo.lastIndexedAt = idx.indexedAt;
      repo.indexedCommitSha = idx.commitSha;
      repo.updatedAt = idx.indexedAt;

      const ts = nowIso();
      const memoryEntry: MemoryEntry = {
        id: `mem-${randomUUID().slice(0, 8)}`,
        type: 'repository',
        title: `Indexed ${repo.fullName} (${idx.filesIndexed} files)`,
        content: `Stack: ${idx.technologies.map((t) => t.name).join(', ') || 'unknown'}. APIs: ${idx.apiCatalog.length}, Tests: ${idx.testCatalog.length}. Commit: ${idx.commitSha.slice(0, 12)}.`,
        scope: 'repository',
        projectId: repo.projectId,
        repositoryId: repo.id,
        source: `indexer:${idx.id}`,
        author: user.email,
        confidence: 0.95,
        version: 1,
        status: 'active',
        evidenceRefs: [],
        createdAt: ts,
        updatedAt: ts,
      };
      state.memoryEntries.unshift(memoryEntry);

      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'repository:index',
        resourceType: 'repository',
        resourceId: repo.id,
        outcome: 'success',
        details: `Indexed ${repo.fullName}: ${idx.filesIndexed} files, ${idx.apiCatalog.length} APIs`,
      });
      realtimeBus.publish('repositories:updated', repo.projectId);
      res.json({ repository: repo, index: idx, memoryEntry });
    },
  );

  router.post(
    '/projects/:id/intelligence/query',
    requirePerm('read', 'project_intelligence'),
    (req: AuthedRequest, res) => {
      const user = req.autcirUser!;
      const projectId = paramStr(req.params.id);
      const question = str(req.body?.question, 2000);
      if (!question) {
        res.status(400).json({ error: 'Question is required' });
        return;
      }
      if (!canAccessProjectId(user, projectId)) {
        denyProjectAccess(user, res, 'project', projectId, projectId);
        return;
      }
      const indexes = store.getState().projectIndexes.filter((i) => i.projectId === projectId);
      res.json(answerIntelligenceQuestion(indexes, question));
    },
  );

  router.get('/brain/scheduler', requirePerm('read', 'scheduler'), (_req, res) => {
    const activeConcurrentSteps = store
      .getState()
      .orchestrationPlans.flatMap((p) => p.steps)
      .filter((s) => s.status === 'running' || s.status === 'assigned').length;
    res.json({
      config: schedulerConfig,
      activeConcurrentSteps,
      availableCapacity: Math.max(0, schedulerConfig.maxConcurrentAgents - activeConcurrentSteps),
    });
  });

  router.patch(
    '/brain/scheduler',
    requirePerm('governance:write', 'scheduler'),
    (req: AuthedRequest, res) => {
      if (typeof req.body?.maxConcurrentAgents === 'number') {
        schedulerConfig.maxConcurrentAgents = Math.min(12, Math.max(1, Math.round(req.body.maxConcurrentAgents)));
      }
      if (typeof req.body?.defaultTimeoutMs === 'number') {
        schedulerConfig.defaultTimeoutMs = Math.max(5_000, req.body.defaultTimeoutMs);
      }
      if (typeof req.body?.maxRetries === 'number') {
        schedulerConfig.maxRetries = Math.min(10, Math.max(0, Math.round(req.body.maxRetries)));
      }
      res.json({ config: schedulerConfig });
    },
  );

  router.post(
    '/brain/plans/:id/schedule',
    requirePerm('runs:manage', 'plan'),
    (req: AuthedRequest, res) => {
      const user = req.autcirUser!;
      const planId = paramStr(req.params.id);
      const state = store.getState();
      const plan = state.orchestrationPlans.find((p) => p.id === planId);
      if (!plan) {
        res.status(404).json({ error: 'Orchestration plan not found' });
        return;
      }
      if (!canAccessProjectId(user, plan.projectId)) {
        denyProjectAccess(user, res, 'plan', plan.id, plan.projectId);
        return;
      }
      if (plan.securityPolicyGate.required && !plan.securityPolicyGate.approved) {
        res.status(403).json({ error: 'System 3 Security Policy Gate approval is required before scheduling.' });
        return;
      }

      const repo = state.repositories.find((r) => r.projectId === plan.projectId);
      const decision = selectReadyStepsToSchedule({
        plan,
        allPlans: state.orchestrationPlans,
        agents: state.agents,
        budgets: state.budgets,
        config: schedulerConfig,
        repositoryId: repo?.id,
      });

      const ts = nowIso();
      const workspaces = [];
      const dispatchedRuns: AgentRun[] = [];
      for (const item of decision.eligibleSteps) {
        item.step.status = 'running';
        item.step.startedAt = ts;
        const ws = createIsolatedWorkspace({
          planId: plan.id,
          stepId: item.step.id,
          projectId: plan.projectId,
          repository: repo,
        });
        state.executionWorkspaces.unshift(ws);
        workspaces.push(ws);
        item.step.workspaceId = ws.id;

        if (item.agent) {
          const run: AgentRun = {
            id: `run-${randomUUID().slice(0, 8)}`,
            agentId: item.agent.id,
            agentName: item.agent.name,
            provider: item.agent.provider,
            projectId: plan.projectId,
            repositoryId: repo?.id,
            planId: plan.id,
            stepId: item.step.id,
            summary: `Scheduled step "${item.step.title}"`,
            status: 'running',
            events: [],
            startedAt: ts,
            createdAt: ts,
            updatedAt: ts,
          };
          state.runs.unshift(run);
          dispatchedRuns.push(run);
          item.step.runId = run.id;
        }
      }

      if (decision.eligibleSteps.length > 0) {
        plan.stage = 'executing';
        plan.updatedAt = ts;
      }
      store.save();
      res.json({
        plan,
        scheduledCount: decision.eligibleSteps.length,
        skipped: decision.skipped,
        workspaces,
        dispatchedRuns,
      });
    },
  );

  router.post('/brain/plans/:id/pause', requirePerm('runs:manage', 'plan'), (req: AuthedRequest, res) => {
    const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Orchestration plan not found' });
      return;
    }
    plan.paused = true;
    plan.updatedAt = nowIso();
    store.save();
    res.json({ plan });
  });

  router.post('/brain/plans/:id/resume', requirePerm('runs:manage', 'plan'), (req: AuthedRequest, res) => {
    const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Orchestration plan not found' });
      return;
    }
    plan.paused = false;
    plan.updatedAt = nowIso();
    store.save();
    res.json({ plan });
  });

  router.post('/brain/plans/:id/cancel', requirePerm('runs:manage', 'plan'), (req: AuthedRequest, res) => {
    const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Orchestration plan not found' });
      return;
    }
    plan.paused = true;
    plan.stage = 'blocked';
    plan.updatedAt = nowIso();
    store.save();
    res.json({ plan });
  });

  router.post(
    '/brain/plans/:id/steps/:stepId/retry',
    requirePerm('runs:manage', 'plan'),
    (req: AuthedRequest, res) => {
      const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
      if (!plan) {
        res.status(404).json({ error: 'Orchestration plan not found' });
        return;
      }
      const step = plan.steps.find((s) => s.id === paramStr(req.params.stepId));
      if (!step) {
        res.status(404).json({ error: 'Step not found' });
        return;
      }
      step.status = 'ready';
      step.retryCount = (step.retryCount ?? 0) + 1;
      plan.updatedAt = nowIso();
      store.save();
      res.json({ plan });
    },
  );

  router.get('/brain/plans/:id/workspaces', requirePerm('read', 'workspace'), (req: AuthedRequest, res) => {
    const workspaces = store
      .getState()
      .executionWorkspaces.filter((w) => w.planId === paramStr(req.params.id));
    res.json({ workspaces });
  });

  router.get('/brain/workspaces/:id/diff', requirePerm('read', 'workspace'), (req: AuthedRequest, res) => {
    const ws = store.getState().executionWorkspaces.find((w) => w.id === paramStr(req.params.id));
    if (!ws) {
      res.status(404).json({ error: 'Execution workspace not found' });
      return;
    }
    const inspected = inspectWorkspaceDiff(ws);
    ws.changedFiles = inspected.changedFiles;
    if (inspected.diff) ws.diffPreview = inspected.diff;
    ws.status = inspected.status;
    ws.updatedAt = nowIso();
    store.save();
    res.json({
      workspace: ws,
      changedFiles: inspected.changedFiles,
      diff: inspected.diff,
      status: inspected.status,
      error: inspected.error,
    });
  });

  router.delete('/brain/workspaces/:id', requirePerm('runs:manage', 'workspace'), (req: AuthedRequest, res) => {
    const ws = store.getState().executionWorkspaces.find((w) => w.id === paramStr(req.params.id));
    if (!ws) {
      res.status(404).json({ error: 'Execution workspace not found' });
      return;
    }
    const repo = store.getState().repositories.find((r) => r.id === ws.repositoryId);
    const updated = cleanupIsolatedWorkspace(ws, repo);
    store.save();
    res.json({ workspace: updated });
  });

  router.post('/brain/plans/:id/artifacts', requirePerm('docs:write', 'artifact'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Plan not found' });
      return;
    }
    const kind = (str(req.body?.kind, 40) || 'plan') as CollaborationArtifactKind;
    const title = str(req.body?.title, 140) || 'Collaboration Artifact';
    const summary = str(req.body?.summary, 4000);
    const artifact: CollaborationArtifact = {
      id: `art-${randomUUID().slice(0, 8)}`,
      projectId: plan.projectId,
      planId: plan.id,
      kind,
      title,
      summary,
      content: summary,
      verticalId: str(req.body?.verticalId, 80) || undefined,
      stepId: str(req.body?.stepId, 80) || undefined,
      filePaths: Array.isArray(req.body?.filePaths) ? strArr(req.body.filePaths, 30, 300) : [],
      authorEmail: user.email,
      comments: [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    plan.artifacts = plan.artifacts ?? [];
    plan.artifacts.unshift(artifact);
    plan.updatedAt = nowIso();
    store.save();
    res.status(201).json({ plan, artifact });
  });

  router.get('/brain/plans/:id/reviews', requirePerm('read', 'review'), (req: AuthedRequest, res) => {
    const reviews = store.getState().reviewReports.filter((r) => r.planId === paramStr(req.params.id));
    res.json({ reviews });
  });

  router.post('/brain/plans/:id/review', requirePerm('runs:manage', 'review'), (req: AuthedRequest, res) => {
    const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Plan not found' });
      return;
    }
    const state = store.getState();
    const review = runAutomatedPlanReview({
      plan,
      workspaces: state.executionWorkspaces,
      indexes: state.projectIndexes,
    });
    state.reviewReports.unshift(review);
    plan.stage = review.status === 'changes_requested' ? 'review' : 'approval_pending';
    plan.updatedAt = nowIso();
    store.save();
    res.status(201).json({ plan, review });
  });

  router.post('/brain/reviews/:id/decide', requirePerm('approvals:decide', 'review'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const review = store.getState().reviewReports.find((r) => r.id === paramStr(req.params.id));
    if (!review) {
      res.status(404).json({ error: 'Review report not found' });
      return;
    }
    const plan = review.planId
      ? store.getState().orchestrationPlans.find((p) => p.id === review.planId)
      : undefined;
    if (
      plan?.createdBy &&
      selfApprovalBlocked(plan.createdBy, user.id, store.getState().users, (u) => canAccessProjectId(u, plan.projectId))
    ) {
      res.status(403).json({ error: 'Self-approval is blocked while another eligible reviewer exists.' });
      return;
    }
    const decision = req.body?.decision === 'reject' ? 'rejected' : 'approved';
    review.status = decision === 'approved' ? 'approved' : 'changes_requested';
    review.decidedBy = user.email;
    review.decisionNote = str(req.body?.note, 500) || undefined;
    review.decidedAt = nowIso();
    if (plan) {
      plan.updatedAt = nowIso();
    }
    store.save();
    res.json({ review, plan });
  });

  router.post('/brain/plans/:id/deliver', requirePerm('runs:manage', 'plan'), async (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Plan not found' });
      return;
    }
    let prUrl: string | undefined;
    let prWarning: string | undefined;
    if (req.body?.createPullRequest) {
      const repoId = str(req.body?.repositoryId, 80) || plan.repositoryId;
      const repo = store.getState().repositories.find((r) => r.id === repoId);
      const ghToken = store.getIntegrationSecret('github');
      const head = str(req.body?.headBranch, 120);
      if (repo && ghToken && head) {
        const pr = await createGitHubPullRequest(repo.fullName, ghToken, {
          title: str(req.body?.prTitle, 140) || plan.title,
          head,
          base: repo.defaultBranch || 'main',
          body: plan.objective,
        });
        if (pr.ok) prUrl = pr.prUrl;
        else prWarning = pr.error;
      } else {
        prWarning = 'GitHub token, repository, or headBranch not configured for automated PR delivery.';
      }
    }
    plan.deliveryState = 'completed';
    plan.stage = 'completion';
    plan.completedAt = nowIso();
    plan.updatedAt = plan.completedAt;
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'plan:deliver',
      resourceType: 'plan',
      resourceId: plan.id,
      outcome: 'success',
      details: `Delivered plan "${plan.title}"${prUrl ? ` (${prUrl})` : ''}`,
    });
    res.json({ plan, prUrl, prWarning });
  });

  return router;
}
