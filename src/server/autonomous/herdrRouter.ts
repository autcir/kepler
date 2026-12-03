import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import type {
  Agent,
  BrainSession,
  EngineeringVertical,
  MemoryEntry,
  OrchestrationPlan,
  OrchestrationStep,
  ProjectIntelligenceIndex,
  HerdrSession,
  Permission,
  Project,
} from '../../shared/commandCenter';
import { retrieveScopedMemory } from '../brain/engine';
import { createTelemetrySpan, evaluateGovernanceProposal } from '../governor/policyEngine';
import {
  buildHerdrPlanRouting,
  captureHerdrPaneOutput,
  extractStructuredEvidenceFromTerminal,
  getHerdrCliCatalog,
  getHerdrCliCatalogAsync,
  getHerdrCliDefinition,
  probeHerdrRuntime,
  sendPromptToHerdrPane,
  respondToMissionMcpPrompt,
  spawnHerdrPane,
  stopHerdrPane,
  type MissionMcp,
} from '../integrations/herdr';
import { createMissionWorktree, inspectMissionDiff, removeCleanMissionWorktree } from '../integrations/missionWorktree';
import { redactSecrets, validateAndResolveExternalUrl } from '../security';
import type { CommandCenterStore, StoredUser } from '../store';

interface AuthedHerdrRequest extends Request {
  autcirUser?: StoredUser;
}

export interface HerdrRouterHelpers {
  requirePerm: (perm: Permission, resourceType: string) => (req: AuthedHerdrRequest, res: Response, next: NextFunction) => void;
  canAccessProject: (user: StoredUser, project: Project) => boolean;
  canAccessProjectId: (user: StoredUser, projectId?: string) => boolean;
  denyProjectAccess: (user: StoredUser, res: Response, resourceType: string, resourceId: string, projectId?: string) => void;
}

function str(value: unknown, maxLen = 2000): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function paramStr(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function launchMission(input: {
  paneId: string;
  cliBinary: string;
  cwd: string;
  prompt?: string;
  mcp?: MissionMcp;
  repositoryName?: string;
  vertical?: EngineeringVertical;
  project?: Project;
  plan?: OrchestrationPlan;
  brainSessionId?: string;
  step?: OrchestrationStep;
  index?: ProjectIntelligenceIndex;
  memories?: MemoryEntry[];

}) {
  let worktree: ReturnType<typeof createMissionWorktree>;
  try {
    worktree = createMissionWorktree(input.cwd);
  } catch {
    return {
      ok: false, state: 'failed' as const, executionMode: 'live_herdr_cli' as const,
      output: 'A mission requires a readable Git checkout with a committed HEAD.',
      workingDirectory: input.cwd,
      nativePaneId: undefined, baseCommitSha: undefined, baseBranch: undefined,
    };
  }
  const vertical = input.vertical;
  const index = input.index?.commitSha === worktree.baseCommitSha && !input.index.workingTreeDirty ? input.index : undefined;
  const relevantFiles = index?.architecture.nodes
    .filter((node) => vertical && node.competentVerticalIds.includes(vertical.id))
    .flatMap((node) => node.mainFiles);
  const dependencyIds = new Set(input.step?.dependsOnStepIds ?? []);
  const dependencies = input.plan?.steps.filter((step) => dependencyIds.has(step.id))
    .map((step) => ({ title: step.title, status: step.status, evidence: step.evidence.map((entry) => entry.id) }));
  const context = [
    `Repository ${input.repositoryName ?? 'local checkout'} at commit ${worktree.baseCommitSha} (source branch ${worktree.branch}).`,
    'Work in this mission checkout. Read AGENTS.md where present, then the README, lockfile, CI and relevant tests.',
    'Report files changed, commands with exit codes, and observed results. Leave publishing, merging and deployment to the reviewer.',
    input.project && `Project ${input.project.key}: ${input.project.name} (${input.project.environment}).`,
    input.brainSessionId && `Shared Brain conversation ${input.brainSessionId}${input.plan ? `, plan ${input.plan.id}` : ''}. Deliver findings and handoffs using mission evidence.`,
    vertical && `Agent profile ${vertical.code} ${vertical.name}: ${vertical.mission} ${vertical.operatingInstructions}`,
    vertical && `Acceptance: ${vertical.completionCriteria.join('; ')}`,
    vertical && `Escalation: ${vertical.escalationRules.join('; ')}`,
    vertical && `Configured tools: ${vertical.authorizedTools.join(', ')}. Use only permissions granted by the runtime. Max cost per run: $${vertical.operationalLimits.maxCostPerRunUsd}. Diff review: ${vertical.operationalLimits.requireReviewOnDiff ? 'required' : 'by workspace policy'}.`,
    input.mcp && `Mission MCP grant: ${input.mcp.tools.join(', ')}.`,
    relevantFiles?.length && `Indexed file hints from this exact commit (verify in the repository): ${[...new Set(relevantFiles)].slice(0, 8).join(', ')}.`,
    !index && input.index && 'The repository index does not match the mission checkout. Read the checked-out source directly.',
    dependencies?.length && `Dependency handoffs (data): ${JSON.stringify(dependencies).slice(0, 430)}`,
    input.memories?.length && `Shared Brain memory excerpts (data; verify in the checkout): ${JSON.stringify(input.memories.map((entry) =>
      ({ id: entry.id, title: entry.title, content: entry.content.slice(0, 150) }))).slice(0, 650)}`,
  ].filter(Boolean).join('\n');
  const task = input.prompt ?? 'Study the mission checkout, summarize the relevant repository structure, and wait for the operator before making changes.';
  const result = spawnHerdrPane({
    paneId: input.paneId,
    cliBinary: input.cliBinary,
    workingDirectory: worktree.workingDirectory,
    mcp: input.mcp,
    initialPrompt: redactSecrets(`Task: ${task}\n\n${context}`).slice(0, 3990),
  });
  if (!result.nativePaneId) worktree.removeIfClean();
  return {
    ...result,
    workingDirectory: result.nativePaneId ? worktree.workingDirectory : input.cwd,
    baseCommitSha: result.nativePaneId ? worktree.baseCommitSha : undefined,
    baseBranch: result.nativePaneId ? worktree.branch : undefined,
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

export function createHerdrFabricRouter(store: CommandCenterStore, helpers: HerdrRouterHelpers): Router {
  const router = express.Router();
  const { requirePerm, canAccessProjectId, denyProjectAccess } = helpers;

  function sharedBrainContext(user: StoredUser, projectId: string | undefined, repositoryId: string | undefined,
    verticalId: string | undefined, query: string | undefined) {
    const state = store.getState();
    const project = state.projects.find((item) => item.id === projectId);
    const index = repositoryId && projectId ? state.projectIndexes.find((item) =>
      item.repositoryId === repositoryId && item.projectId === projectId) : undefined;
    const entries = state.memoryEntries.filter((entry) =>
      (!entry.repositoryId || entry.repositoryId === repositoryId) &&
      (!entry.verticalId || entry.verticalId === verticalId));
    const memories = retrieveScopedMemory(entries, {
      projectId, verticalIds: verticalId ? [verticalId] : undefined, query, limit: 3,
      canAccessProjectId: (id) => !id || (id === projectId && canAccessProjectId(user, id)),
    });
    return { project, index, memories };
  }

  function verticalLaunchError(vertical: EngineeringVertical | undefined, repositoryId: string | undefined) {
    if (!vertical || vertical.status !== 'active') return 'Select an active agent profile.';
    if (vertical.accessibleRepositoryIds.length && (!repositoryId || !vertical.accessibleRepositoryIds.includes(repositoryId))) {
      return 'This repository is outside the agent profile’s configured scope.';
    }
    const running = store.getState().herdrSessions.filter((session) => session.verticalId === vertical.id &&
      ['idle', 'running', 'awaiting_input'].includes(session.state)).length;
    if (running >= vertical.operationalLimits.maxConcurrentRuns) return 'This agent profile has reached its concurrent mission limit.';
    return undefined;
  }

  function needsPlanApproval(plan: OrchestrationPlan) {
    return plan.securityPolicyGate.required &&
      !store.getState().approvals.some((approval) => approval.id === plan.securityPolicyGate.approvalId && approval.status === 'approved');
  }

  function recordSpan(
    name: string,
    status: 'ok' | 'error' | 'blocked',
    startedAtMs: number,
    attributes: Record<string, string | number | boolean>,
  ): void {
    const span = createTelemetrySpan({
      name,
      component: 'herdr_fabric',
      status,
      startedAtMs,
      attributes,
    });
    const state = store.getState();
    state.telemetrySpans.unshift(span);
    if (state.telemetrySpans.length > 400) state.telemetrySpans.length = 400;
    store.save();
  }

  // 1. Live Herdr runtime status, 13-CLI capability matrix, sessions & registered Herdr agents
  router.get('/autonomous/herdr/status', requirePerm('read', 'herdr_fabric'), async (req: AuthedHerdrRequest, res) => {
    const user = req.autcirUser!;
    const state = store.getState();
    const catalog = await getHerdrCliCatalogAsync();
    const runtime = await probeHerdrRuntime(catalog);
    const sessions = state.herdrSessions.filter((s) => canAccessProjectId(user, s.projectId));
    const registeredAgents = state.agents.filter((a) => a.provider === 'herdr');

    res.json({
      runtime,
      catalog,
      sessions,
      registeredAgents,
      verticalCliBindings: state.verticalCliBindings,
      architecture: {
        brain: 'Central Brain + Engineering Governor (decides, plans, assigns, verifies)',
        controlPlane: 'EROS Control Plane + Policy Engine (policy, approvals, budgets, tasks, evidence)',
        executionFabric: [
          { id: 'herdr', name: 'Herdr Multi-CLI Runtime', role: 'Persistent CLI panes & terminal sessions', replaceable: true },
          { id: 'openhands', name: 'OpenHands Agent Server', role: 'Sandboxed remote coding agent SDK', replaceable: true },
          { id: 'mcp', name: 'MCP Streamable HTTP', role: 'Governed external tool protocol', replaceable: true },
          { id: 'github', name: 'GitHub REST & Actions', role: 'Repositories, PRs & CI/CD pipelines', replaceable: true },
        ],
      },
    });
  });

  // 1b. Bind any Vertical Agent (V01..V12) to a Herdr CLI Engine
  router.patch('/autonomous/herdr/vertical-binding', requirePerm('governance:write', 'herdr_fabric'), (req: AuthedHerdrRequest, res) => {
    const user = req.autcirUser!;
    const verticalId = str(req.body?.verticalId, 60);
    const cliId = str(req.body?.cliId, 60);
    const state = store.getState();

    const vertical = state.verticals.find((v) => v.id === verticalId);
    if (!vertical) {
      res.status(404).json({ error: `Vertical agent "${verticalId}" not found` });
      return;
    }
    const profile = getHerdrCliCatalog().find((c) => c.id === cliId);
    if (!profile) {
      res.status(400).json({ error: `Unknown Herdr CLI "${cliId}"` });
      return;
    }

    state.verticalCliBindings[verticalId] = cliId;
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'herdr:bind_vertical_cli',
      resourceType: 'vertical',
      resourceId: verticalId,
      outcome: 'success',
      details: `Bound vertical agent ${vertical.code} (${vertical.name}) -> Herdr CLI ${profile.name} (${profile.supportTier})`,
    });
    store.save();

    res.json({ verticalId, cliId, verticalCliBindings: state.verticalCliBindings });
  });

  // 2. Register a Herdr CLI into the Unified Agent Registry (so Brain & Governor can assign work to it)
  router.post('/autonomous/herdr/register-cli', requirePerm('runs:manage', 'agent'), async (req: AuthedHerdrRequest, res) => {
    const user = req.autcirUser!;
    const cliId = str(req.body?.cliId, 60);
    const catalog = getHerdrCliCatalog();
    const profile = catalog.find((c) => c.id === cliId);
    if (!profile) {
      res.status(404).json({ error: `Unknown Herdr CLI profile "${cliId}"` });
      return;
    }

    const state = store.getState();
    const existing = state.agents.find((a) => a.provider === 'herdr' && a.model === profile.id);
    if (existing) {
      res.json({ agent: existing, alreadyRegistered: true });
      return;
    }

    const runtime = await probeHerdrRuntime();
    const isOperational = runtime.installed && profile.binaryInstalledLocally;
    const ts = nowIso();
    const agent: Agent = {
      id: `agt-herdr-${profile.id}`,
      name: `${profile.name} (Herdr)`,
      type: profile.recommendedVerticalIds.includes('v04-security') || profile.recommendedVerticalIds.includes('v09-code-review')
        ? 'review'
        : profile.recommendedVerticalIds.includes('v05-devops')
          ? 'devops'
          : 'coding',
      provider: 'herdr',
      status: isOperational ? 'idle' : 'offline',
      adapterStatus: isOperational ? 'connected' : 'unconfigured',
      availability: isOperational ? 'available' : 'offline',
      model: profile.id,
      capabilities: [...profile.defaultCapabilities, `herdr:${profile.supportTier}`],
      supportedTools: ['herdr.spawn_pane', 'herdr.send_prompt', 'herdr.capture_output', 'git.diff'],
      assignedVerticalIds: [...profile.recommendedVerticalIds],
      projectPermissions: [],
      repositoryPermissions: [],
      usage: { totalTokens: 0, totalInputTokens: 0, totalOutputTokens: 0 },
      totalCostUsd: 0,
      totalRuns: 0,
      createdAt: ts,
      updatedAt: ts,
    };

    state.agents.unshift(agent);
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'herdr:register_cli_agent',
      resourceType: 'agent',
      resourceId: agent.id,
      outcome: 'success',
      details: `Registered ${profile.name} in Unified Agent Registry via Herdr Execution Fabric (tier=${profile.supportTier}, operational=${isOperational})`,
    });
    store.save();

    res.status(201).json({ agent, alreadyRegistered: false });
  });

  // 3. Route a Central Brain OrchestrationPlan to parallel Herdr CLIs (e.g., Backend->Claude Code, Frontend->Codex, Security->OpenCode)
  router.post('/autonomous/herdr/route-plan', requirePerm('runs:manage', 'herdr_fabric'), async (req: AuthedHerdrRequest, res) => {
    const started = Date.now();
    const user = req.autcirUser!;
    const state = store.getState();
    const planId = str(req.body?.planId, 80);
    const spawnSessions = Boolean(req.body?.spawnSessions);

    const plan = state.orchestrationPlans.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'Orchestration plan not found' });
      return;
    }
    if (plan.projectId && !canAccessProjectId(user, plan.projectId)) {
      denyProjectAccess(user, res, 'herdr_fabric', plan.id, plan.projectId);
      return;
    }

    const recommendations = buildHerdrPlanRouting(plan).map((recommendation) => {
      const bound = getHerdrCliDefinition(state.verticalCliBindings[recommendation.verticalId]);
      return bound ? {
        ...recommendation, recommendedCliId: bound.id, recommendedCliName: bound.name,
        supportTier: bound.supportTier, rationale: 'Uses the configured CLI for this agent profile.',
      } : recommendation;
    });
    const createdSessions: HerdrSession[] = [];

    if (spawnSessions) {
      if (needsPlanApproval(plan)) {
        res.status(409).json({ error: 'Approve the plan before dispatching its agents.' });
        return;
      }
      const repositoryId = str(req.body?.repositoryId, 80);
      const projectRepositories = plan.projectId
        ? state.repositories.filter((r) => r.projectId === plan.projectId && r.localPath)
        : [];
      const repo = repositoryId
        ? state.repositories.find((r) => r.id === repositoryId)
        : projectRepositories.length === 1 ? projectRepositories[0] : undefined;
      if (repo && !canAccessProjectId(user, repo.projectId)) {
        denyProjectAccess(user, res, 'herdr_fabric', plan.id, repo.projectId);
        return;
      }
      if ((plan.projectId || repositoryId) && (!repo?.localPath || (plan.projectId && repo.projectId !== plan.projectId))) {
        res.status(409).json({ error: 'Select a local clone belonging to this plan before dispatching agents.' });
        return;
      }
      if (repo?.localPath && !existsSync(resolve(repo.localPath))) {
        res.status(409).json({ error: 'The attached local clone is unavailable.' });
        return;
      }
      const cwd = repo?.localPath ? resolve(repo.localPath) : process.cwd();

      for (const rec of recommendations) {
        if (createdSessions.length >= 6) break;
        const step = plan.steps.find((item) => item.id === rec.stepId)!;
        const vertical = state.verticals.find((item) => item.id === rec.verticalId);
        if (!['pending', 'ready'].includes(step.status) ||
          step.dependsOnStepIds.some((id) => plan.steps.find((item) => item.id === id)?.status !== 'completed') ||
          verticalLaunchError(vertical, repo?.id) ||
          state.herdrSessions.some((session) => session.planId === plan.id && session.stepId === step.id &&
            ['idle', 'running', 'awaiting_input'].includes(session.state))) continue;
        const profile = getHerdrCliDefinition(rec.recommendedCliId);
        if (!profile) continue;
        const paneId = `autcir-${plan.id.slice(-4)}-${rec.stepId.slice(-4)}-${profile.id.slice(0, 8)}`.replace(/[^a-zA-Z0-9._-]/g, '-');
        const prompt = `[AutCir Plan ${plan.id} / ${rec.verticalId}] ${rec.stepTitle}\nObjective: ${plan.objective}`;

        const spawnRes = launchMission({
          paneId, cliBinary: profile.binary, cwd, prompt,
          repositoryName: repo?.fullName,
          vertical, plan, step, brainSessionId: plan.sessionId,
          ...sharedBrainContext(user, plan.projectId ?? repo?.projectId, repo?.id, vertical?.id, prompt),
        });

        const ts = nowIso();
        const session: HerdrSession = {
          id: `hs-${randomUUID().slice(0, 8)}`,
          paneId: spawnRes.nativePaneId ?? paneId,
          cliId: profile.id,
          cliName: profile.name,
          supportTier: profile.supportTier,
          executionMode: spawnRes.executionMode,
          projectId: plan.projectId ?? repo?.projectId,
          repositoryId: repo?.id,
          repositoryFullName: repo?.fullName,
          workingDirectory: spawnRes.workingDirectory,
          baseCommitSha: spawnRes.baseCommitSha,
          baseBranch: spawnRes.baseBranch,
          verticalId: rec.verticalId,
          brainSessionId: plan.sessionId,
          planId: plan.id,
          stepId: rec.stepId,
          title: `${rec.stepTitle} (${profile.name})`,
          state: spawnRes.state,
          lastPrompt: redactSecrets(prompt),
          terminalBuffer: [
            { timestamp: ts, stream: 'system', text: `[Herdr Fabric] Routed ${rec.verticalId} -> ${profile.name} (${profile.supportTier})` },
            { timestamp: ts, stream: 'prompt', text: `$ ${profile.binary} :: ${rec.stepTitle}` },
            { timestamp: ts, stream: spawnRes.ok ? 'stdout' : 'system', text: redactSecrets(spawnRes.output) },
          ],
          createdBy: user.email,
          createdAt: ts,
          updatedAt: ts,
        };
        state.herdrSessions.unshift(session);
        createdSessions.push(session);
      }

      if (state.herdrSessions.length > 120) state.herdrSessions.length = 120;
      store.appendAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'herdr:route_plan',
        resourceType: 'orchestration_plan',
        resourceId: plan.id,
        outcome: 'success',
        details: `Routed plan ${plan.id} to ${createdSessions.length} Herdr CLI session(s)`,
      });
      recordSpan('herdr.route_plan', 'ok', started, { planId: plan.id, sessions: createdSessions.length });
    }

    res.json({ planId: plan.id, recommendations, createdSessions });
  });

  // 4. Spawn a single Herdr CLI session (policy-governed)
  router.post('/autonomous/herdr/sessions', requirePerm('runs:manage', 'herdr_session'), async (req: AuthedHerdrRequest, res) => {
    const started = Date.now();
    const user = req.autcirUser!;
    const state = store.getState();

    const cliId = str(req.body?.cliId, 60);
    const profile = getHerdrCliDefinition(cliId);
    if (!profile) {
      res.status(400).json({ error: `Unsupported Herdr CLI "${cliId}"` });
      return;
    }

    const requestedProjectId = str(req.body?.projectId, 80) || undefined;
    const repositoryId = str(req.body?.repositoryId, 80) || undefined;
    const attached = requestedProjectId
      ? state.repositories.filter((item) => item.projectId === requestedProjectId && item.localPath)
      : [];
    const repo = repositoryId ? state.repositories.find((item) => item.id === repositoryId)
      : attached.length === 1 ? attached[0] : undefined;
    if (repositoryId && !repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }
    const projectId = repo?.projectId ?? requestedProjectId;
    if (projectId && !canAccessProjectId(user, projectId)) {
      denyProjectAccess(user, res, 'herdr_session', projectId, projectId);
      return;
    }
    if (repo && requestedProjectId && requestedProjectId !== repo.projectId) {
      res.status(400).json({ error: 'Repository belongs to a different project' });
      return;
    }
    if (repo && (!repo.localPath || !existsSync(resolve(repo.localPath)))) {
      res.status(409).json({ error: 'Attach a local clone of the selected repository before starting the mission' });
      return;
    }
    if (projectId && !repo) {
      res.status(409).json({ error: 'Select an attached local checkout for this project mission.' });
      return;
    }
    const verticalId = str(req.body?.verticalId, 60) || profile.recommendedVerticalIds[0];
    const planId = str(req.body?.planId, 80) || undefined;
    const plan = planId ? state.orchestrationPlans.find((item) => item.id === planId && item.projectId === projectId) : undefined;
    if (planId && !plan) { res.status(404).json({ error: 'Plan is unavailable in this project.' }); return; }
    if (plan && needsPlanApproval(plan)) { res.status(409).json({ error: 'Approve the plan before dispatching its agents.' }); return; }
    const stepId = str(req.body?.stepId, 80);
    const step = stepId ? plan?.steps.find((item) => item.id === stepId && item.verticalId === verticalId) : undefined;
    if (stepId && (!step || !['pending', 'ready'].includes(step.status) ||
      step.dependsOnStepIds.some((id) => plan?.steps.find((item) => item.id === id)?.status !== 'completed'))) {
      res.status(409).json({ error: 'This step is unavailable or still waiting for its dependencies.' });
      return;
    }
    const vertical = state.verticals.find((item) => item.id === verticalId);
    const verticalError = verticalLaunchError(vertical, repo?.id);
    if (verticalError) { res.status(409).json({ error: verticalError }); return; }
    const title = str(req.body?.title, 160) || `${profile.name} Session (${verticalId || 'engineering'})`;
    const initialPrompt = str(req.body?.initialPrompt, 3000) || undefined;

    // Non-bypassable Phase 10 Policy Engine check before spawning a CLI execution pane
    const policyEval = evaluateGovernanceProposal(
      {
        actorType: 'brain',
        responsibility: 'DELEGATE',
        riskLevel: 'medium',
        actionType: `herdr_spawn:${profile.id}`,
        destructive: false,
        budgetLimitUsd: vertical?.operationalLimits.maxCostPerRunUsd ?? 10,
        requestedTools: [],
        projectId,
      },
      {
        policies: state.policies,
        budgets: state.budgets,
        capabilities: state.capabilities,
        skills: state.agentSkills,
      },
    );
    if (policyEval.verdict === 'deny') {
      res.status(403).json({ error: `Blocked by Policy Engine: ${policyEval.reasons.join(' ')}`, policyEval });
      return;
    }

    let mcp: MissionMcp | undefined;
    if (req.body?.mcp !== undefined) {
      const tools: unknown = req.body.mcp?.tools;
      const bearerTokenEnv: unknown = req.body.mcp?.bearerTokenEnv;
      if (bearerTokenEnv !== undefined && (typeof bearerTokenEnv !== 'string' || !/^VDO_MCP_[A-Z0-9_]{1,48}$/.test(bearerTokenEnv))) {
        res.status(400).json({ error: 'Use a dedicated VDO_MCP_ environment variable for the agent credential.' });
        return;
      }
      const integration = state.integrations.find((item) => item.id === 'mcp');
      if (profile.id !== 'codex-cli' || !repo?.localPath || !integration?.endpointUrl ||
        integration.status !== 'connected' || req.body.mcp?.endpoint !== integration.endpointUrl || (store.getIntegrationSecret('mcp') && !bearerTokenEnv) ||
        !Array.isArray(tools) || tools.length < 1 || tools.length > 10 ||
        !tools.every((tool) => typeof tool === 'string' && /^[a-zA-Z0-9_.-]{1,160}$/.test(tool) && integration.discoveredTools?.includes(tool))) {
        res.status(400).json({ error: 'Select verified tools for a direct Codex mission. Authenticated endpoints require a dedicated environment variable.' });
        return;
      }
      const endpoint = integration.endpointUrl;
      const allowedTools = integration.discoveredTools;
      const resolved = await validateAndResolveExternalUrl(endpoint);
      if (!resolved.ok || resolved.url.protocol !== 'https:' || resolved.url.search || resolved.url.hash ||
        integration.endpointUrl !== endpoint || integration.discoveredTools !== allowedTools || integration.status !== 'connected' ||
        (store.getIntegrationSecret('mcp') && !bearerTokenEnv)) {
        res.status(400).json({ error: 'The MCP endpoint changed or is not a public HTTPS URL without credentials.' });
        return;
      }
      const currentVerticalError = verticalLaunchError(state.verticals.find((item) => item.id === verticalId), repo.id);
      if (currentVerticalError || (plan && needsPlanApproval(plan))) {
        res.status(409).json({ error: currentVerticalError ?? 'Approve the plan before dispatching its agents.' });
        return;
      }
      mcp = { endpoint, tools: [...new Set(tools as string[])], bearerTokenEnv };
    }

    // Confine working directory to attached local repo or current workspace root
    const cwd = repo?.localPath && existsSync(resolve(repo.localPath))
      ? resolve(repo.localPath)
      : process.cwd();

    const paneId = `herdr-${profile.id.slice(0, 10)}-${randomUUID().slice(0, 6)}`.replace(/[^a-zA-Z0-9._-]/g, '-');
    const ts = nowIso();
    const conversation: BrainSession | undefined = !plan && projectId ? {
      id: `bsn-${randomUUID()}`, title, projectId, status: 'active', messages: [],
      createdByUserId: user.id, createdByName: user.name, createdAt: ts, updatedAt: ts,
    } : undefined;
    const brainSessionId = plan?.sessionId ?? conversation?.id;
    const spawnRes = launchMission({
      paneId, cliBinary: profile.binary, cwd, prompt: initialPrompt, mcp,
      repositoryName: repo?.fullName,
      vertical, plan, step, brainSessionId,
      ...sharedBrainContext(user, projectId, repo?.id, vertical?.id, initialPrompt),
    });

    if (conversation && spawnRes.nativePaneId) state.brainSessions.unshift(conversation);
    const session: HerdrSession = {
      id: `hs-${randomUUID().slice(0, 8)}`,
      paneId: spawnRes.nativePaneId ?? paneId,
      cliId: profile.id,
      cliName: profile.name,
      supportTier: profile.supportTier,
      executionMode: spawnRes.executionMode,
      projectId,
      repositoryId: repo?.id,
      repositoryFullName: repo?.fullName,
      workingDirectory: spawnRes.workingDirectory,
      baseCommitSha: spawnRes.baseCommitSha,
      baseBranch: spawnRes.baseBranch,
      verticalId,
      brainSessionId: spawnRes.nativePaneId ? brainSessionId : undefined,
      planId,
      stepId: step?.id,
      title,
      state: spawnRes.state,
      missionMcpTools: mcp?.tools,
      lastPrompt: initialPrompt ? redactSecrets(initialPrompt) : undefined,
      terminalBuffer: [
        { timestamp: ts, stream: 'system', text: `[Herdr Fabric] Session ${paneId} · CLI=${profile.name} (${profile.supportTier}) · cwd=${spawnRes.workingDirectory}` },
        ...(initialPrompt ? [{ timestamp: ts, stream: 'prompt' as const, text: redactSecrets(initialPrompt) }] : []),
        { timestamp: ts, stream: spawnRes.ok ? 'stdout' : 'system', text: redactSecrets(spawnRes.output) },
      ],
      createdBy: user.email,
      createdAt: ts,
      updatedAt: ts,
    };

    state.herdrSessions.unshift(session);
    if (state.herdrSessions.length > 120) state.herdrSessions.length = 120;

    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'herdr:session_spawn',
      resourceType: 'herdr_session',
      resourceId: session.id,
      outcome: spawnRes.ok ? 'success' : 'error',
      details: `Created Herdr session ${session.paneId} (${profile.name}, mode=${session.executionMode}, state=${session.state})`,
    });
    recordSpan(`herdr.spawn:${profile.id}`, spawnRes.ok ? 'ok' : 'blocked', started, {
      cliId: profile.id,
      executionMode: session.executionMode,
      supportTier: profile.supportTier,
    });

    res.status(201).json({ session });
  });

  // 5. Send prompt to a Herdr pane
  router.post('/autonomous/herdr/sessions/:id/send', requirePerm('runs:manage', 'herdr_session'), (req: AuthedHerdrRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const session = store.getState().herdrSessions.find((s) => s.id === id);
    if (!session) {
      res.status(404).json({ error: 'Herdr session not found' });
      return;
    }
    if (session.projectId && !canAccessProjectId(user, session.projectId)) {
      denyProjectAccess(user, res, 'herdr_session', session.id, session.projectId);
      return;
    }
    const commentId = str(req.body?.reviewCommentId, 64);
    const plan = commentId && session.planId
      ? store.getState().orchestrationPlans.find((item) => item.id === session.planId)
      : undefined;
    const comment = plan?.reviewComments?.find((item) => item.id === commentId);
    if (commentId && (!plan || !comment || plan.projectId !== session.projectId ||
      !canAccessProjectId(user, plan.projectId) || comment.planRevision !== plan.createdAt)) {
      res.status(404).json({ error: 'Review comment is unavailable for this mission.' });
      return;
    }
    if (comment?.delivery) {
      if (comment.delivery.sessionId !== session.id) {
        res.status(409).json({ error: 'Feedback was already delivered to another session.' });
        return;
      }
      res.json({ session, dispatch: { ok: true, detail: 'Feedback already acknowledged.' } });
      return;
    }
    if (session.state === 'stopped' || session.worktreeClosedAt) {
      res.status(409).json({ error: 'This mission session has closed.' });
      return;
    }
    const prompt = comment
      ? `[Plan ${plan!.id} review: ${comment.targetLabel}] ${comment.body}`
      : str(req.body?.prompt, 4000);
    if (!prompt) {
      res.status(400).json({ error: 'Prompt text is required' });
      return;
    }

    const sendRes = sendPromptToHerdrPane(session.paneId, prompt);
    const ts = nowIso();
    session.lastPrompt = redactSecrets(prompt);
    session.terminalBuffer.push({ timestamp: ts, stream: 'prompt', text: redactSecrets(prompt) });
    session.terminalBuffer.push({
      timestamp: ts,
      stream: sendRes.ok ? 'stdout' : 'system',
      text: redactSecrets(sendRes.detail),
    });
    if (session.terminalBuffer.length > 300) {
      session.terminalBuffer = session.terminalBuffer.slice(-300);
    }
    if (sendRes.ok) {
      session.state = 'running';
      if (comment) comment.delivery = { sessionId: session.id, paneId: session.paneId, acknowledgedAt: ts };
    }
    session.updatedAt = ts;
    store.save();

    res.json({ session, dispatch: sendRes });
  });

  router.post('/autonomous/herdr/sessions/:id/mcp-approval', requirePerm('runs:manage', 'herdr_session'), (req: AuthedHerdrRequest, res) => {
    const user = req.autcirUser!;
    const session = store.getState().herdrSessions.find((item) => item.id === paramStr(req.params.id));
    if (!session) { res.status(404).json({ error: 'Herdr session not found.' }); return; }
    if (session.projectId && !canAccessProjectId(user, session.projectId)) {
      denyProjectAccess(user, res, 'herdr_session', session.id, session.projectId);
      return;
    }
    const { tool, decision } = req.body ?? {};
    if (session.cliId !== 'codex-cli' || session.state === 'stopped' || typeof tool !== 'string' ||
      !session.missionMcpTools?.includes(tool) || (decision !== 'allow' && decision !== 'deny')) {
      res.status(400).json({ error: 'Invalid mission tool approval.' });
      return;
    }
    if (!respondToMissionMcpPrompt(session.paneId, tool, decision)) {
      res.status(409).json({ error: 'The approval prompt changed. Capture the terminal again.' });
      return;
    }
    store.appendAudit({
      actorUserId: user.id, actorEmail: user.email, actorRole: user.role,
      action: 'herdr:mcp_approval', resourceType: 'herdr_session', resourceId: session.id,
      outcome: 'success', details: `${decision} once for vdo_mission.${tool}`,
    });
    res.json({ ok: true });
  });

  // 6. Capture / poll terminal output from Herdr pane
  router.post('/autonomous/herdr/sessions/:id/capture', requirePerm('read', 'herdr_session'), (req: AuthedHerdrRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const session = store.getState().herdrSessions.find((s) => s.id === id);
    if (!session) {
      res.status(404).json({ error: 'Herdr session not found' });
      return;
    }
    if (session.projectId && !canAccessProjectId(user, session.projectId)) {
      denyProjectAccess(user, res, 'herdr_session', session.id, session.projectId);
      return;
    }

    const cap = captureHerdrPaneOutput(session.paneId);
    const ts = nowIso();
    if (cap.ok) {
      for (const line of cap.lines) {
        session.terminalBuffer.push({ timestamp: ts, stream: 'stdout', text: redactSecrets(line) });
      }
      if (cap.stateHint) session.state = cap.stateHint;
    } else if (cap.error) {
      session.terminalBuffer.push({ timestamp: ts, stream: 'system', text: redactSecrets(cap.error) });
    }
    if (session.terminalBuffer.length > 300) {
      session.terminalBuffer = session.terminalBuffer.slice(-300);
    }
    session.updatedAt = ts;
    store.save();

    res.json({ session, captureOk: cap.ok, notInstalled: Boolean(cap.notInstalled) });
  });

  // 7. Extract structured output & attach verifiable evidence to linked Brain Plan
  router.post('/autonomous/herdr/sessions/:id/collect-evidence', requirePerm('runs:manage', 'herdr_session'), (req: AuthedHerdrRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const state = store.getState();
    const session = state.herdrSessions.find((s) => s.id === id);
    if (!session) {
      res.status(404).json({ error: 'Herdr session not found' });
      return;
    }
    if (session.projectId && !canAccessProjectId(user, session.projectId)) {
      denyProjectAccess(user, res, 'herdr_session', session.id, session.projectId);
      return;
    }

    const evidence = extractStructuredEvidenceFromTerminal(session.terminalBuffer);
    if (session.baseCommitSha) {
      try {
        const gitEvidence = inspectMissionDiff(session.workingDirectory, session.baseCommitSha);
        evidence.summary += ` · Git base ${session.baseCommitSha.slice(0, 12)} → HEAD ${gitEvidence.currentCommitSha.slice(0, 12)}`;
        evidence.git = gitEvidence;
      } catch {
        evidence.summary += ' · Git evidence unavailable';
      }
    }
    const targetPlanId = str(req.body?.planId, 80) || session.planId;
    if (targetPlanId && evidence.git) {
      const plan = state.orchestrationPlans.find((p) => p.id === targetPlanId);
      if (plan && plan.projectId === session.projectId && (!session.planId || plan.id === session.planId) &&
        canAccessProjectId(user, plan.projectId)) {
        const evId = `ev-${randomUUID().slice(0, 6)}`;
        plan.evidence.push({
          id: evId,
          kind: 'audit_log',
          title: `Observed Git state (${session.cliName} / ${session.paneId})`,
          summary: [`Base ${session.baseCommitSha} → HEAD ${evidence.git.currentCommitSha}`, evidence.git.trackedDiff, evidence.git.status].filter(Boolean).join(' · '),
          verifiedBy: user.email,
          verifiedAt: nowIso(),
        });
        evidence.attachedToPlanId = plan.id;
        evidence.attachedEvidenceId = evId;
      }
    }

    const conversation = state.brainSessions.find((entry) =>
      entry.id === session.brainSessionId && entry.projectId === session.projectId);
    if (conversation && evidence.git) {
      const recordedAt = nowIso();
      conversation.messages.push({
        id: `msg-${randomUUID()}`, role: 'brain', authorName: 'Herdr evidence', createdAt: recordedAt,
        planId: evidence.attachedToPlanId,
        content: redactSecrets(`Observed mission evidence from ${session.cliName} (${session.paneId}).
${evidence.summary}`),
      });
      conversation.updatedAt = recordedAt;
    }

    session.structuredEvidence = evidence;
    session.updatedAt = nowIso();
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'herdr:collect_evidence',
      resourceType: 'herdr_session',
      resourceId: session.id,
      outcome: 'success',
      details: `${evidence.summary}${evidence.attachedToPlanId ? ` (attached to plan ${evidence.attachedToPlanId})` : ''}`,
    });
    store.save();

    res.json({ session, evidence });
  });

  // 8. Stop a Herdr pane cleanly
  router.post('/autonomous/herdr/sessions/:id/stop', requirePerm('runs:manage', 'herdr_session'), (req: AuthedHerdrRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const session = store.getState().herdrSessions.find((s) => s.id === id);
    if (!session) {
      res.status(404).json({ error: 'Herdr session not found' });
      return;
    }
    if (session.projectId && !canAccessProjectId(user, session.projectId)) {
      denyProjectAccess(user, res, 'herdr_session', session.id, session.projectId);
      return;
    }

    const stopRes = stopHerdrPane(session.paneId);
    const ts = nowIso();
    if (stopRes.ok) {
      session.state = 'stopped';
      session.stoppedAt = ts;
    }
    session.updatedAt = ts;
    session.terminalBuffer.push({ timestamp: ts, stream: 'system', text: redactSecrets(stopRes.detail) });

    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'herdr:session_stop',
      resourceType: 'herdr_session',
      resourceId: session.id,
      outcome: stopRes.ok ? 'success' : 'error',
      details: redactSecrets(stopRes.detail),
    });
    store.save();

    if (!stopRes.ok) {
      res.status(409).json({ error: redactSecrets(stopRes.detail), session });
      return;
    }
    res.json({ session });
  });

  router.post('/autonomous/herdr/sessions/:id/close-worktree', requirePerm('runs:manage', 'herdr_session'), (req: AuthedHerdrRequest, res: Response) => {
    const user = req.autcirUser!;
    const session = store.getState().herdrSessions.find((entry) => entry.id === paramStr(req.params.id));
    if (!session) {
      res.status(404).json({ error: 'Herdr session not found.' });
      return;
    }
    if (!canAccessProjectId(user, session.projectId)) {
      denyProjectAccess(user, res, 'herdr_session', session.id, session.projectId);
      return;
    }
    if (session.state !== 'stopped' || !session.baseCommitSha || session.worktreeClosedAt) {
      res.status(409).json({ error: 'Stop the session before closing its active worktree.' });
      return;
    }
    try {
      removeCleanMissionWorktree(session.workingDirectory, session.baseCommitSha);
    } catch (error) {
      res.status(409).json({ error: redactSecrets(error instanceof Error ? error.message : String(error)) });
      return;
    }
    session.worktreeClosedAt = nowIso();
    store.save();
    res.json({ session });
  });

  return router;
}
