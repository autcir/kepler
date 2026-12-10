import { randomUUID } from 'node:crypto';
import express, { type Router } from 'express';
import type { CollaborationArtifactKind, MemoryEntry, ReviewFinding, ReviewReport } from '../../shared/commandCenter';
import { retrieveScopedMemory } from '../brain/engine';
import { runReviewCheck } from '../brain/reviewRunner';
import {
  cleanupIsolatedWorkspace,
  createIsolatedWorkspace,
  inspectWorkspaceDiff,
} from '../execution/workspace';
import {
  buildStepContextPackage,
  DEFAULT_SCHEDULER_CONFIG,
  selectReadyStepsToSchedule,
} from '../execution/scheduler';
import { realtimeBus } from '../realtimeBus';
import { nowIso, paramStr, type AuthedRequest, type RouterHelpers, str, strArr } from '../routerHelpers';
import type { CommandCenterStore } from '../store';
import { answerIntelligenceQuestion, indexLocalRepository } from './indexer';

export function createPhase9Router(store: CommandCenterStore, helpers: RouterHelpers): Router {
  const router = express.Router();
  const { requirePerm, canAccessProject, canAccessProjectId, denyProjectAccess } = helpers;

  let schedulerConfig = { ...DEFAULT_SCHEDULER_CONFIG };

  router.get('/projects/:id/intelligence', requirePerm('read', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const state = store.getState();
    const project = state.projects.find((p) => p.id === id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    if (!canAccessProject(req.autcirUser!, project)) {
      denyProjectAccess(req.autcirUser!, res, 'project', id, id);
      return;
    }
    const repositories = state.repositories.filter((r) => r.projectId === id);
    const indexes = state.projectIndexes.filter((idx) => idx.projectId === id);
    const techMap = new Map<string, (typeof indexes)[number]['technologies'][number]>();
    for (const idx of indexes) {
      for (const t of idx.technologies) {
        if (!techMap.has(t.name)) techMap.set(t.name, t);
      }
    }

    res.json({
      project: { id: project.id, key: project.key, name: project.name },
      repositories: repositories.map((r) => ({
        id: r.id,
        fullName: r.fullName,
        provider: r.provider,
        localPath: r.localPath,
        defaultBranch: r.defaultBranch,
        indexStatus: r.indexStatus ?? 'unindexed',
        lastIndexedAt: r.lastIndexedAt,
        indexedCommitSha: r.indexedCommitSha,
      })),
      indexes,
      summary: {
        indexedRepositoryCount: indexes.length,
        totalFilesIndexed: indexes.reduce((s, i) => s + i.filesIndexed, 0),
        totalSymbols: indexes.reduce((s, i) => s + i.symbolCount, 0),
        totalApiEndpoints: indexes.reduce((s, i) => s + i.apiEndpointsCount, 0),
        totalDatabaseSchemas: indexes.reduce((s, i) => s + i.databaseSchemasCount, 0),
        totalTestSuites: indexes.reduce((s, i) => s + i.testSuitesCount, 0),
        totalDebtFindings: indexes.reduce((s, i) => s + i.debtFindingsCount, 0),
        totalSecurityFindings: indexes.reduce((s, i) => s + i.securityFindingsCount, 0),
        technologies: Array.from(techMap.values()),
      },
    });
  });

  router.post('/repositories/:id/index', requirePerm('repos:sync', 'repository'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const state = store.getState();
    const repo = state.repositories.find((r) => r.id === id);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }
    if (!canAccessProjectId(req.autcirUser!, repo.projectId)) {
      denyProjectAccess(req.autcirUser!, res, 'repository', id, repo.projectId);
      return;
    }
    const project = state.projects.find((p) => p.id === repo.projectId);
    if (!project) {
      res.status(404).json({ error: 'Parent project not found' });
      return;
    }
    const excludePatterns = strArr(req.body?.excludePatterns, 30, 120);
    const index = indexLocalRepository({ project, repository: repo, excludePatterns });
    const existingIdx = state.projectIndexes.findIndex((i) => i.repositoryId === repo.id);
    if (existingIdx >= 0) state.projectIndexes[existingIdx] = index;
    else state.projectIndexes.unshift(index);

    repo.indexStatus = 'indexed';
    repo.lastIndexedAt = index.indexedAt;
    repo.indexedCommitSha = index.commitSha;
    repo.updatedAt = index.indexedAt;

    const memoryEntry: MemoryEntry = {
      id: `mem-${randomUUID().slice(0, 10)}`,
      type: 'repository',
      scope: 'repository',
      status: 'active',
      title: `Repository Index: ${repo.fullName}`,
      content: `Indexed ${index.filesIndexed} files, ${index.symbolCount} symbols, ${index.apiEndpointsCount} endpoints, ${index.testSuitesCount} test suites.`,
      projectId: project.id,
      repositoryId: repo.id,
      tags: index.technologies.map((t) => t.name.toLowerCase()),
      createdBy: req.autcirUser!.email,
      createdAt: index.indexedAt,
      updatedAt: index.indexedAt,
    };
    state.memoryEntries.unshift(memoryEntry);
    store.save();
    res.json({ repository: repo, index, memoryEntry });
  });

  router.post('/projects/:id/intelligence/query', requirePerm('read', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const state = store.getState();
    const project = state.projects.find((p) => p.id === id) ?? null;
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    if (!canAccessProject(req.autcirUser!, project)) {
      denyProjectAccess(req.autcirUser!, res, 'project', id, id);
      return;
    }
    const question = str(req.body?.question, 400);
    if (!question) {
      res.status(400).json({ error: 'Question is required' });
      return;
    }
    const repositories = state.repositories.filter((r) => r.projectId === id);
    const indexes = state.projectIndexes.filter((idx) => idx.projectId === id);
    const result = answerIntelligenceQuestion({ question, project, repositories, indexes });
    res.json(result);
  });

  router.get('/brain/scheduler', requirePerm('read', 'orchestration_plan'), (_req, res) => {
    const activeConcurrentSteps = store
      .getState()
      .orchestrationPlans.flatMap((p) => p.steps)
      .filter((s) => s.status === 'running').length;
    res.json({
      config: {
        ...schedulerConfig,
        maxConcurrentSteps: schedulerConfig.maxConcurrentAgents,
        pauseOnFailure: false,
        autoRetryLimit: schedulerConfig.maxRetries,
      },
      activeConcurrentSteps,
      availableCapacity: Math.max(0, schedulerConfig.maxConcurrentAgents - activeConcurrentSteps),
    });
  });

  router.patch('/brain/scheduler', requirePerm('runs:manage', 'orchestration_plan'), (req, res) => {
    const maxConcurrent = Number(req.body?.maxConcurrentAgents ?? req.body?.maxConcurrentSteps);
    if (Number.isFinite(maxConcurrent) && maxConcurrent >= 1 && maxConcurrent <= 16) {
      schedulerConfig.maxConcurrentAgents = Math.round(maxConcurrent);
    }
    const maxRetries = Number(req.body?.maxRetries ?? req.body?.autoRetryLimit);
    if (Number.isFinite(maxRetries) && maxRetries >= 0 && maxRetries <= 5) {
      schedulerConfig.maxRetries = Math.round(maxRetries);
    }
    res.json({
      config: {
        ...schedulerConfig,
        maxConcurrentSteps: schedulerConfig.maxConcurrentAgents,
        pauseOnFailure: false,
        autoRetryLimit: schedulerConfig.maxRetries,
      },
    });
  });

  router.post('/brain/plans/:id/schedule', requirePerm('runs:manage', 'orchestration_plan'), (req: AuthedRequest, res) => {
    const planId = paramStr(req.params.id);
    const state = store.getState();
    const plan = state.orchestrationPlans.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'Orchestration plan not found' });
      return;
    }
    if (!canAccessProjectId(req.autcirUser!, plan.projectId)) {
      denyProjectAccess(req.autcirUser!, res, 'orchestration_plan', plan.id, plan.projectId);
      return;
    }

    const decision = selectReadyStepsToSchedule({
      plan,
      allPlans: state.orchestrationPlans,
      agents: state.agents,
      budgets: state.budgets,
      config: schedulerConfig,
    });

    const repo = state.repositories.find((r) => r.projectId === plan.projectId);
    const hasOpenHands = Boolean(state.integrations.find((i) => i.id === 'openhands')?.endpointUrl);
    const createdWorkspaces: typeof state.workspaces = [];
    const dispatchedRuns: typeof state.runs = [];
    const project = state.projects.find((p) => p.id === plan.projectId) ?? null;
    const indexes = state.projectIndexes.filter((idx) => idx.projectId === plan.projectId);
    const memories = retrieveScopedMemory({
      entries: state.memoryEntries,
      projectId: plan.projectId,
      verticalIds: plan.involvedVerticalIds,
    });

    for (const item of decision.eligibleSteps) {
      const ws = createIsolatedWorkspace({
        planId: plan.id,
        stepId: item.step.id,
        projectId: plan.projectId,
        repository: repo,
        hasOpenHandsRuntime: hasOpenHands,
      });
      state.workspaces.unshift(ws);
      createdWorkspaces.push(ws);

      const vertical = state.verticals.find((v) => v.id === item.step.verticalId);
      const pkg = buildStepContextPackage({
        plan,
        step: item.step,
        vertical,
        project,
        repositories: repo ? [repo] : [],
        indexes,
        memories,
        policies: state.policies,
      });

      item.step.status = 'running';
      item.step.assignedAgentId = item.agent?.id;
      item.step.outputSummary = `${item.reason} · context ready (${pkg.relevantFiles.length} files)`;
    }

    if (decision.eligibleSteps.length > 0) {
      plan.stage = 'executing';
    }
    plan.updatedAt = nowIso();
    store.save();
    realtimeBus.publish('plan_scheduled', plan.projectId, { planId: plan.id, count: decision.eligibleSteps.length });

    res.json({
      plan,
      scheduledCount: decision.eligibleSteps.length,
      skipped: decision.skipped,
      workspaces: createdWorkspaces,
      dispatchedRuns,
    });
  });

  router.post('/brain/plans/:id/pause', requirePerm('runs:manage', 'orchestration_plan'), (req: AuthedRequest, res) => {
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

  router.post('/brain/plans/:id/resume', requirePerm('runs:manage', 'orchestration_plan'), (req: AuthedRequest, res) => {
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

  router.post('/brain/plans/:id/cancel', requirePerm('runs:manage', 'orchestration_plan'), (req: AuthedRequest, res) => {
    const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Orchestration plan not found' });
      return;
    }
    plan.stage = 'cancelled';
    plan.updatedAt = nowIso();
    store.save();
    res.json({ plan });
  });

  router.post('/brain/plans/:id/steps/:stepId/retry', requirePerm('runs:manage', 'orchestration_plan'), (req: AuthedRequest, res) => {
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
    step.retryCount += 1;
    plan.updatedAt = nowIso();
    store.save();
    res.json({ plan });
  });

  router.get('/brain/plans/:id/workspaces', requirePerm('read', 'orchestration_plan'), (req: AuthedRequest, res) => {
    const planId = paramStr(req.params.id);
    const workspaces = store.getState().workspaces.filter((w) => w.planId === planId);
    res.json({ workspaces });
  });

  router.get('/brain/workspaces/:id/diff', requirePerm('read', 'orchestration_plan'), (req: AuthedRequest, res) => {
    const ws = store.getState().workspaces.find((w) => w.id === paramStr(req.params.id));
    if (!ws) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }
    const inspected = inspectWorkspaceDiff(ws);
    ws.changedFiles = inspected.changedFiles;
    ws.diffPreview = inspected.diff;
    ws.status = inspected.status;
    res.json({
      workspace: ws,
      changedFiles: inspected.changedFiles,
      diff: inspected.diff,
      status: inspected.status,
      error: inspected.error,
    });
  });

  router.delete('/brain/workspaces/:id', requirePerm('runs:manage', 'orchestration_plan'), (req: AuthedRequest, res) => {
    const state = store.getState();
    const ws = state.workspaces.find((w) => w.id === paramStr(req.params.id));
    if (!ws) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }
    const repo = state.repositories.find((r) => r.id === ws.repositoryId);
    cleanupIsolatedWorkspace(ws, repo);
    store.save();
    res.json({ workspace: ws });
  });

  router.post('/brain/plans/:id/artifacts', requirePerm('runs:manage', 'orchestration_plan'), (req: AuthedRequest, res) => {
    const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Orchestration plan not found' });
      return;
    }
    const artifact = {
      id: `art-${randomUUID().slice(0, 10)}`,
      kind: (str(req.body?.kind, 40) || 'spec') as CollaborationArtifactKind,
      title: str(req.body?.title, 180) || 'Engineering Artifact',
      summary: str(req.body?.summary, 2000) || '',
      verticalId: str(req.body?.verticalId, 80) || undefined,
      stepId: str(req.body?.stepId, 80) || undefined,
      filePaths: strArr(req.body?.filePaths, 30, 240),
      createdBy: req.autcirUser!.email,
      createdAt: nowIso(),
    };
    plan.artifacts.unshift(artifact);
    plan.updatedAt = nowIso();
    store.save();
    res.status(201).json({ plan, artifact });
  });

  router.get('/brain/plans/:id/reviews', requirePerm('read', 'orchestration_plan'), (req, res) => {
    const planId = paramStr(req.params.id);
    const reviews = store.getState().reviewReports.filter((r) => r.planId === planId);
    res.json({ reviews });
  });

  router.post('/brain/plans/:id/review', requirePerm('approvals:request', 'orchestration_plan'), (req: AuthedRequest, res) => {
    const state = store.getState();
    const plan = state.orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Orchestration plan not found' });
      return;
    }
    const repo = state.repositories.find((r) => r.projectId === plan.projectId);
    const check = repo?.localPath ? runReviewCheck(repo.localPath) : { ok: true, passed: true, summary: 'Static metadata review complete.' };
    const findings: ReviewFinding[] = check.passed
      ? []
      : [
          {
            id: `fnd-${randomUUID().slice(0, 8)}`,
            severity: 'warning',
            category: 'verification',
            title: 'Verification Check Flagged Issues',
            detail: check.summary,
          },
        ];
    const review: ReviewReport = {
      id: `rev-${randomUUID().slice(0, 10)}`,
      planId: plan.id,
      projectId: plan.projectId ?? '',
      status: 'pending',
      findings,
      summary: check.summary,
      createdAt: nowIso(),
    };
    state.reviewReports.unshift(review);
    plan.stage = 'verifying';
    plan.updatedAt = nowIso();
    store.save();
    res.status(201).json({ plan, review });
  });

  router.post('/brain/reviews/:id/decide', requirePerm('approvals:decide', 'orchestration_plan'), (req: AuthedRequest, res) => {
    const state = store.getState();
    const review = state.reviewReports.find((r) => r.id === paramStr(req.params.id));
    if (!review) {
      res.status(404).json({ error: 'Review not found' });
      return;
    }
    const decision = req.body?.decision === 'reject' ? 'rejected' : 'approved';
    review.status = decision;
    review.decidedBy = req.autcirUser!.email;
    review.decisionNote = str(req.body?.note, 400) || undefined;
    review.decidedAt = nowIso();
    const plan = state.orchestrationPlans.find((p) => p.id === review.planId);
    store.save();
    res.json({ review, plan });
  });

  router.post('/brain/plans/:id/deliver', requirePerm('runs:manage', 'orchestration_plan'), (req: AuthedRequest, res) => {
    const plan = store.getState().orchestrationPlans.find((p) => p.id === paramStr(req.params.id));
    if (!plan) {
      res.status(404).json({ error: 'Orchestration plan not found' });
      return;
    }
    plan.stage = 'completed';
    plan.completedAt = nowIso();
    plan.updatedAt = nowIso();
    store.save();
    res.json({ plan });
  });

  return router;
}
