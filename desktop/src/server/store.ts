import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type {
  Agent,
  AgentRun,
  AgentSkill,
  Approval,
  AuditEvent,
  AuditVerifyResult,
  AutonomousMandate,
  BrainSession,
  BudgetLimit,
  CapabilityActivationSnapshot,
  CapabilityRegistryEntry,
  ClosedLoopWorkflow,
  ContinuousEngineeringReport,
  DaemonRuntimeState,
  EngineeringVertical,
  ExecutionWorkspace,
  GovernanceDecision,
  GovernancePolicy,
  HerdrMachine,
  HerdrSession,
  HerdrTerminalLine,
  Incident,
  IntegrationId,
  IntegrationPublic,
  KnowledgeDocument,
  MemoryEntry,
  ModelBenchmarkRun,
  ModelComparisonReport,
  ModelRoute,
  OrchestrationPlan,
  Organization,
  PortfolioSignal,
  Project,
  ProjectIntelligenceIndex,
  Repository,
  ReviewReport,
  Role,
  Task,
  Team,
  TeamInvite,
  TeamNotification,
  TelemetrySpan,
  UserPublic,
} from '../shared/commandCenter';
import type {
  InstalledMcpServer,
  InstalledPlugin,
  KeplerJsonHook,
  RepoStudyReportRecord,
} from '../shared/storeCatalog';
import type { N8nDraft, WorkflowRun, WorkflowSummary } from '../shared/workflows';
import { createSpecialistSkills } from './brain/specialistSkills';
import { createDefaultVerticals } from './brain/verticals';
import { createDefaultModelRoleRoutes } from './governor/benchmarkHarness';
import { createDefaultAgentSkills, createDefaultCapabilities } from './governor/skillsCatalog';
import {
  configureVaultKeyFile,
  hashPassword,
  redactSecrets,
  sealSecret,
  unsealSecret,
} from './security';
import { KeplerSqliteAdapter } from './sqliteStore';

export class WorkspaceWriteConflict extends Error {
  constructor(message = 'Workspace write conflict detected; please reload state and retry.') {
    super(message);
    this.name = 'WorkspaceWriteConflict';
  }
}

export interface StoredUser extends UserPublic {
  passwordHash: string;
}

export interface StoredIntegration extends IntegrationPublic {
  sealedSecret?: string;
}

export interface OtlpConfig {
  endpointUrl?: string;
  sealedAuthHeader?: string;
}

export interface CommandCenterState {
  schemaVersion: number;
  organization: Organization;
  teams: Team[];
  users: StoredUser[];
  teamInvites: TeamInvite[];
  notifications: TeamNotification[];
  projects: Project[];
  repositories: Repository[];
  tasks: Task[];
  agents: Agent[];
  runs: AgentRun[];
  approvals: Approval[];
  incidents: Incident[];
  documents: KnowledgeDocument[];
  integrations: StoredIntegration[];
  policies: GovernancePolicy[];
  budgets: BudgetLimit[];
  auditLogs: AuditEvent[];
  verticals: EngineeringVertical[];
  brainSessions: BrainSession[];
  orchestrationPlans: OrchestrationPlan[];
  memoryEntries: MemoryEntry[];
  modelRoutes: ModelRoute[];
  projectIndexes: ProjectIntelligenceIndex[];
  executionWorkspaces: ExecutionWorkspace[];
  workspaces: ExecutionWorkspace[];
  reviewReports: ReviewReport[];
  governanceDecisions: GovernanceDecision[];
  agentSkills: AgentSkill[];
  capabilities: CapabilityRegistryEntry[];
  continuousReports: ContinuousEngineeringReport[];
  benchmarkRuns: ModelBenchmarkRun[];
  telemetrySpans: TelemetrySpan[];
  capabilitySnapshots: CapabilityActivationSnapshot[];
  modelComparisonReports: ModelComparisonReport[];
  autonomousMandates: AutonomousMandate[];
  portfolioSignals: PortfolioSignal[];
  closedLoopWorkflows: ClosedLoopWorkflow[];
  daemonState: DaemonRuntimeState;
  herdrMachines: HerdrMachine[];
  herdrSessions: HerdrSession[];
  verticalCliBindings: Record<string, string>;
  workflows: WorkflowSummary[];
  workflowRuns: WorkflowRun[];
  n8nDrafts: N8nDraft[];
  installedMcpServers: InstalledMcpServer[];
  installedPlugins: InstalledPlugin[];
  jsonHooks: KeplerJsonHook[];
  repoStudyReports: RepoStudyReportRecord[];
  otlpConfig?: OtlpConfig;
  taskSequence: number;
}

function nowIso(): string {
  return new Date().toISOString();
}

function computeAuditHash(
  event: Omit<AuditEvent, 'hash'>,
): string {
  const payload = JSON.stringify({
    seq: event.seq,
    timestamp: event.timestamp,
    actorUserId: event.actorUserId,
    actorEmail: event.actorEmail,
    actorRole: event.actorRole,
    action: event.action,
    resourceType: event.resourceType,
    resourceId: event.resourceId,
    outcome: event.outcome,
    details: event.details,
    prevHash: event.prevHash,
  });
  return createHash('sha256').update(payload).digest('hex');
}

function createDefaultIntegrations(): StoredIntegration[] {
  return [
    {
      id: 'github',
      name: 'GitHub REST / GraphQL',
      status: process.env.GITHUB_TOKEN?.trim() ? 'unverified' : 'unverified',
      endpointUrl: 'https://api.github.com',
      hasSecret: Boolean(process.env.GITHUB_TOKEN?.trim()),
      notes: 'Repository metadata, commits, pull requests, issues, and CI workflow runs.',
    },
    {
      id: 'eros',
      name: 'EROS Control Plane',
      status: process.env.EROS_API_URL?.trim() ? 'unverified' : 'unconfigured',
      endpointUrl: process.env.EROS_API_URL?.trim() || undefined,
      hasSecret: Boolean(process.env.EROS_API_TOKEN?.trim()),
      notes: 'Canonical enterprise orchestration & engineering records endpoint.',
    },
    {
      id: 'openhands',
      name: 'OpenHands Agent Server',
      status: process.env.OPENHANDS_API_URL?.trim() ? 'unverified' : 'unconfigured',
      endpointUrl: process.env.OPENHANDS_API_URL?.trim() || undefined,
      hasSecret: Boolean(process.env.OPENHANDS_API_KEY?.trim()),
      notes: 'Remote sandboxed coding agent execution runtime.',
    },
    {
      id: 'mcp',
      name: 'Remote MCP Server',
      status: 'unconfigured',
      hasSecret: false,
      notes: 'Streamable HTTP Model Context Protocol server endpoint.',
    },
    {
      id: 'herdr',
      name: 'Herdr Multi-CLI Fabric',
      status: 'unverified',
      hasSecret: false,
      notes: 'Local/SSH multi-CLI execution supervisor.',
    },
    {
      id: 'slack',
      name: 'Slack Webhook Alerts',
      status: process.env.SLACK_WEBHOOK_URL?.trim() ? 'unverified' : 'unconfigured',
      endpointUrl: process.env.SLACK_WEBHOOK_URL?.trim() || undefined,
      hasSecret: false,
      notes: 'Operational and blocked-session alerts via Incoming Webhook.',
    },
    {
      id: 'claude_code',
      name: 'Claude Code Remote Bridge',
      status: 'not_implemented',
      hasSecret: false,
      notes: 'Managed via Herdr local CLI runtime (`claude-code`) rather than remote webhook integration.',
    },
    {
      id: 'codex',
      name: 'Codex Remote Bridge',
      status: 'not_implemented',
      hasSecret: false,
      notes: 'Managed via Herdr local CLI runtime (`codex-cli`) rather than remote webhook integration.',
    },
    {
      id: 'monitoring',
      name: 'Telemetry & Monitoring Adapter',
      status: 'not_implemented',
      hasSecret: false,
      notes: 'Configure OTLP directly under Capabilities & Telemetry.',
    },
  ];
}

function createDefaultState(): CommandCenterState {
  const ts = nowIso();
  const orgId = 'org-kepler-default';
  const sharedWorkspaces: ExecutionWorkspace[] = [];
  return {
    schemaVersion: 2,
    organization: {
      id: orgId,
      name: 'Kepler Engineering',
      slug: 'kepler-engineering',
      createdAt: ts,
      updatedAt: ts,
    },
    teams: [
      {
        id: 'team-platform',
        name: 'Platform Engineering',
        organizationId: orgId,
        memberIds: [],
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    users: [],
    teamInvites: [],
    notifications: [],
    projects: [],
    repositories: [],
    tasks: [],
    agents: [],
    runs: [],
    approvals: [],
    incidents: [],
    documents: [],
    integrations: createDefaultIntegrations(),
    policies: [
      {
        id: 'pol-default-prod-gate',
        name: 'Production & Secret Change Gate',
        category: 'security',
        enforcement: 'enforce',
        description: 'Require independent human approval for production deployments, secret rotations, and policy edits.',
        requireApprovalFor: ['deployment', 'access_change', 'policy_change'],
        updatedBy: 'system',
        updatedAt: ts,
      },
    ],
    budgets: [],
    auditLogs: [],
    verticals: createDefaultVerticals(ts),
    brainSessions: [],
    orchestrationPlans: [],
    memoryEntries: [],
    modelRoutes: createDefaultModelRoleRoutes(),
    projectIndexes: [],
    executionWorkspaces: sharedWorkspaces,
    workspaces: sharedWorkspaces,
    reviewReports: [],
    governanceDecisions: [],
    agentSkills: [...createDefaultAgentSkills(), ...createSpecialistSkills(ts)],
    capabilities: createDefaultCapabilities(),
    continuousReports: [],
    benchmarkRuns: [],
    telemetrySpans: [],
    capabilitySnapshots: [],
    modelComparisonReports: [],
    autonomousMandates: [],
    portfolioSignals: [],
    closedLoopWorkflows: [],
    daemonState: {
      enabled: false,
      mode: 'embedded_bff',
      tickIntervalSeconds: 60,
      ticksCompleted: 0,
      failedCyclesTotal: 0,
      consecutiveErrors: 0,
      recoveredWorkflowsTotal: 0,
      processedIdempotencyKeys: [],
    },
    herdrMachines: [],
    herdrSessions: [],
    verticalCliBindings: {
      'v02-backend': 'claude-code',
      'v03-frontend': 'codex-cli',
      'v04-security': 'opencode',
    },
    workflows: [],
    workflowRuns: [],
    n8nDrafts: [],
    installedMcpServers: [],
    installedPlugins: [],
    jsonHooks: [],
    repoStudyReports: [],
    otlpConfig: process.env.OTLP_ENDPOINT_URL?.trim()
      ? { endpointUrl: process.env.OTLP_ENDPOINT_URL.trim() }
      : undefined,
    taskSequence: 0,
  };
}

export class CommandCenterStore {
  readonly filePath: string;
  readonly sqlite: KeplerSqliteAdapter;
  private state: CommandCenterState;

  constructor(stateFilePath = join(process.cwd(), 'data', 'command-center-state.json')) {
    this.filePath = stateFilePath;
    mkdirSync(dirname(this.filePath), { recursive: true });
    configureVaultKeyFile(join(dirname(this.filePath), '.vault-key'));

    const dbPath = this.filePath.replace(/\.json$/i, '') + '.sqlite';
    this.sqlite = new KeplerSqliteAdapter(dbPath);
    this.state = this.loadState();
  }

  private loadState(): CommandCenterState {
    const defaults = createDefaultState();
    if (!existsSync(this.filePath)) {
      return defaults;
    }
    try {
      const raw = readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<CommandCenterState>;
      const parsedWorkspaces = Array.isArray(parsed.executionWorkspaces) ? parsed.executionWorkspaces : [];
      const merged: CommandCenterState = {
        ...defaults,
        ...parsed,
        organization: parsed.organization ?? defaults.organization,
        teams: Array.isArray(parsed.teams) ? parsed.teams : defaults.teams,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        teamInvites: Array.isArray(parsed.teamInvites) ? parsed.teamInvites : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        repositories: Array.isArray(parsed.repositories) ? parsed.repositories : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        agents: Array.isArray(parsed.agents) ? parsed.agents : [],
        runs: Array.isArray(parsed.runs) ? parsed.runs : [],
        approvals: Array.isArray(parsed.approvals) ? parsed.approvals : [],
        incidents: Array.isArray(parsed.incidents) ? parsed.incidents : [],
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        integrations: Array.isArray(parsed.integrations) && parsed.integrations.length > 0
          ? parsed.integrations
          : defaults.integrations,
        policies: Array.isArray(parsed.policies) ? parsed.policies : defaults.policies,
        budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        verticals: Array.isArray(parsed.verticals) && parsed.verticals.length > 0 ? parsed.verticals : defaults.verticals,
        brainSessions: Array.isArray(parsed.brainSessions) ? parsed.brainSessions : [],
        orchestrationPlans: Array.isArray(parsed.orchestrationPlans) ? parsed.orchestrationPlans : [],
        memoryEntries: Array.isArray(parsed.memoryEntries) ? parsed.memoryEntries : [],
        modelRoutes: Array.isArray(parsed.modelRoutes) && parsed.modelRoutes.length > 0 ? parsed.modelRoutes : defaults.modelRoutes,
        projectIndexes: Array.isArray(parsed.projectIndexes) ? parsed.projectIndexes : [],
        executionWorkspaces: parsedWorkspaces,
        workspaces: parsedWorkspaces,
        reviewReports: Array.isArray(parsed.reviewReports) ? parsed.reviewReports : [],
        governanceDecisions: Array.isArray(parsed.governanceDecisions) ? parsed.governanceDecisions : [],
        agentSkills: Array.isArray(parsed.agentSkills) && parsed.agentSkills.length > 0 ? parsed.agentSkills : defaults.agentSkills,
        capabilities: Array.isArray(parsed.capabilities) && parsed.capabilities.length > 0 ? parsed.capabilities : defaults.capabilities,
        continuousReports: Array.isArray(parsed.continuousReports) ? parsed.continuousReports : [],
        benchmarkRuns: Array.isArray(parsed.benchmarkRuns) ? parsed.benchmarkRuns : [],
        telemetrySpans: Array.isArray(parsed.telemetrySpans) ? parsed.telemetrySpans : [],
        capabilitySnapshots: Array.isArray(parsed.capabilitySnapshots) ? parsed.capabilitySnapshots : [],
        modelComparisonReports: Array.isArray(parsed.modelComparisonReports) ? parsed.modelComparisonReports : [],
        autonomousMandates: Array.isArray(parsed.autonomousMandates) ? parsed.autonomousMandates : [],
        portfolioSignals: Array.isArray(parsed.portfolioSignals) ? parsed.portfolioSignals : [],
        closedLoopWorkflows: Array.isArray(parsed.closedLoopWorkflows) ? parsed.closedLoopWorkflows : [],
        daemonState: parsed.daemonState ? { ...defaults.daemonState, ...parsed.daemonState } : defaults.daemonState,
        herdrMachines: Array.isArray(parsed.herdrMachines) ? parsed.herdrMachines : [],
        herdrSessions: Array.isArray(parsed.herdrSessions) ? parsed.herdrSessions : [],
        verticalCliBindings: parsed.verticalCliBindings ?? defaults.verticalCliBindings,
        workflows: Array.isArray(parsed.workflows) ? parsed.workflows : [],
        workflowRuns: Array.isArray(parsed.workflowRuns) ? parsed.workflowRuns : [],
        n8nDrafts: Array.isArray(parsed.n8nDrafts) ? parsed.n8nDrafts : [],
        installedMcpServers: Array.isArray(parsed.installedMcpServers) ? parsed.installedMcpServers : [],
        installedPlugins: Array.isArray(parsed.installedPlugins) ? parsed.installedPlugins : [],
        jsonHooks: Array.isArray(parsed.jsonHooks) ? parsed.jsonHooks : [],
        repoStudyReports: Array.isArray(parsed.repoStudyReports) ? parsed.repoStudyReports : [],
        otlpConfig: parsed.otlpConfig ?? defaults.otlpConfig,
        taskSequence: typeof parsed.taskSequence === 'number' ? parsed.taskSequence : 0,
      };

      // Ensure any workflow runs left 'running' from a prior crash/restart are marked 'interrupted'
      let reconciled = false;
      for (const wfRun of merged.workflowRuns) {
        if (wfRun.status === 'running') {
          wfRun.status = 'interrupted';
          wfRun.finishedAt = wfRun.finishedAt ?? nowIso();
          reconciled = true;
        }
      }
      if (reconciled) {
        writeFileSync(this.filePath, JSON.stringify(merged, null, 2), 'utf8');
      }
      return merged;
    } catch {
      return defaults;
    }
  }

  getState(): CommandCenterState {
    return this.state;
  }

  save(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp-${process.pid}`;
    writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    renameSync(tmpPath, this.filePath);
  }

  saveWorkflowState(
    patch: Partial<Pick<CommandCenterState, 'workflows' | 'workflowRuns' | 'n8nDrafts'>>,
  ): void {
    if (patch.workflows) this.state.workflows = patch.workflows;
    if (patch.workflowRuns) this.state.workflowRuns = patch.workflowRuns;
    if (patch.n8nDrafts) this.state.n8nDrafts = patch.n8nDrafts;
    this.save();
  }

  appendAudit(
    input: Omit<AuditEvent, 'id' | 'seq' | 'timestamp' | 'prevHash' | 'hash'>,
  ): AuditEvent {
    const logs = this.state.auditLogs;
    const prev = logs[logs.length - 1];
    const seq = (prev?.seq ?? 0) + 1;
    const prevHash = prev?.hash ?? 'GENESIS';
    const base: Omit<AuditEvent, 'hash'> = {
      id: `aud-${randomUUID().slice(0, 8)}`,
      seq,
      timestamp: nowIso(),
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      outcome: input.outcome,
      details: redactSecrets(input.details),
      prevHash,
    };
    const event: AuditEvent = {
      ...base,
      hash: computeAuditHash(base),
    };
    logs.push(event);
    if (logs.length > 2000) {
      this.state.auditLogs = logs.slice(-2000);
    }
    this.save();
    return event;
  }

  verifyAuditChain(): AuditVerifyResult {
    const logs = this.state.auditLogs;
    let expectedPrevHash = 'GENESIS';
    for (let i = 0; i < logs.length; i += 1) {
      const entry = logs[i];
      if (i === 0) {
        expectedPrevHash = entry.prevHash;
      }
      if (entry.prevHash !== expectedPrevHash) {
        return {
          valid: false,
          totalEvents: logs.length,
          brokenAtId: entry.id,
          brokenAtSeq: entry.seq,
          reason: `Audit chain prevHash mismatch at seq ${entry.seq}`,
        };
      }
      const { hash, ...rest } = entry;
      const recomputed = computeAuditHash(rest);
      if (recomputed !== hash) {
        return {
          valid: false,
          totalEvents: logs.length,
          brokenAtId: entry.id,
          brokenAtSeq: entry.seq,
          reason: `Audit payload digest mismatch at seq ${entry.seq}`,
        };
      }
      expectedPrevHash = entry.hash;
    }
    return { valid: true, totalEvents: logs.length };
  }

  createUser(input: { email: string; name: string; password: string; role: Role }): StoredUser {
    const ts = nowIso();
    const user: StoredUser = {
      id: `usr-${randomUUID().slice(0, 8)}`,
      email: input.email.trim().toLowerCase(),
      name: input.name.trim(),
      role: input.role,
      status: 'active',
      passwordHash: hashPassword(input.password),
      createdAt: ts,
    };
    this.state.users.push(user);
    if (this.state.teams[0] && !this.state.teams[0].memberIds.includes(user.id)) {
      this.state.teams[0].memberIds.push(user.id);
      this.state.teams[0].updatedAt = ts;
    }
    this.save();
    return user;
  }

  toPublicUser(user: StoredUser): UserPublic {
    const { passwordHash: _ph, ...pub } = user;
    return pub;
  }

  toPublicIntegration(integration: StoredIntegration): IntegrationPublic {
    const { sealedSecret: _sealed, ...pub } = integration;
    return {
      ...pub,
      hasSecret: Boolean(integration.sealedSecret || this.getEnvSecretForIntegration(integration.id)),
    };
  }

  getPublicIntegrations(): IntegrationPublic[] {
    return this.state.integrations.map((i) => this.toPublicIntegration(i));
  }

  private getEnvSecretForIntegration(id: IntegrationId | string): string | null {
    if (id === 'github') return process.env.GITHUB_TOKEN?.trim() || null;
    if (id === 'eros') return process.env.EROS_API_TOKEN?.trim() || null;
    if (id === 'openhands') return process.env.OPENHANDS_API_KEY?.trim() || null;
    if (id === 'mcp') return process.env.MCP_API_TOKEN?.trim() || null;
    return null;
  }

  setIntegrationSecret(id: IntegrationId | string, secret: string | null): void {
    const integration = this.state.integrations.find((i) => i.id === id);
    if (!integration) return;
    if (secret && secret.trim()) {
      integration.sealedSecret = sealSecret(secret.trim());
      integration.hasSecret = true;
    } else {
      integration.sealedSecret = undefined;
      integration.hasSecret = Boolean(this.getEnvSecretForIntegration(id));
    }
  }

  getIntegrationSecret(id: IntegrationId | string): string | null {
    const integration = this.state.integrations.find((i) => i.id === id);
    if (integration?.sealedSecret) {
      const decrypted = unsealSecret(integration.sealedSecret);
      if (decrypted) return decrypted;
    }
    return this.getEnvSecretForIntegration(id);
  }

  setModelRouteSecret(routeId: string, secret: string | null): void {
    const route = this.state.modelRoutes.find((r) => r.id === routeId);
    if (!route) return;
    if (secret && secret.trim()) {
      route.sealedSecret = sealSecret(secret.trim());
      route.hasSecret = true;
      route.secretSource = 'vault';
    } else {
      route.sealedSecret = undefined;
      route.hasSecret = this.getModelRouteSecretSource(routeId) !== 'none';
      route.secretSource = this.getModelRouteSecretSource(routeId);
    }
    this.save();
  }

  getModelRouteSecretSource(routeId: string): 'vault' | 'env' | 'none' {
    const route = this.state.modelRoutes.find((r) => r.id === routeId);
    if (!route) return 'none';
    if (route.sealedSecret && unsealSecret(route.sealedSecret)) return 'vault';
    if (route.secretEnvVar && process.env[route.secretEnvVar]?.trim()) return 'env';
    if (route.provider === 'gemini_compatible' && process.env.GEMINI_API_KEY?.trim()) return 'env';
    if (route.provider === 'anthropic_compatible' && process.env.ANTHROPIC_API_KEY?.trim()) return 'env';
    if (route.provider === 'openai_compatible' && process.env.OPENAI_API_KEY?.trim()) return 'env';
    return 'none';
  }

  getModelRouteSecret(routeId: string): string | null {
    const route = this.state.modelRoutes.find((r) => r.id === routeId);
    if (!route) return null;
    if (route.sealedSecret) {
      const decrypted = unsealSecret(route.sealedSecret);
      if (decrypted) return decrypted;
    }
    if (route.secretEnvVar && process.env[route.secretEnvVar]?.trim()) {
      return process.env[route.secretEnvVar]!.trim();
    }
    if (route.provider === 'gemini_compatible') return process.env.GEMINI_API_KEY?.trim() || null;
    if (route.provider === 'anthropic_compatible') return process.env.ANTHROPIC_API_KEY?.trim() || null;
    if (route.provider === 'openai_compatible') return process.env.OPENAI_API_KEY?.trim() || null;
    return null;
  }

  setMcpServerSecret(serverId: string, secret: string | null): void {
    const srv = this.state.installedMcpServers.find((s) => s.id === serverId);
    if (!srv) return;
    if (secret && secret.trim()) {
      srv.sealedSecret = sealSecret(secret.trim());
      srv.hasSecret = true;
    } else {
      srv.sealedSecret = undefined;
      srv.hasSecret = Boolean(srv.secretEnvVar && process.env[srv.secretEnvVar]?.trim());
    }
    srv.updatedAt = nowIso();
    this.save();
  }

  getMcpServerSecret(serverId: string): string | null {
    const srv = this.state.installedMcpServers.find((s) => s.id === serverId);
    if (!srv) return null;
    if (srv.sealedSecret) {
      const decrypted = unsealSecret(srv.sealedSecret);
      if (decrypted) return decrypted;
    }
    if (srv.secretEnvVar && process.env[srv.secretEnvVar]?.trim()) {
      return process.env[srv.secretEnvVar]!.trim();
    }
    return null;
  }

  setOtlpConfig(endpointUrl?: string, authHeader?: string | null): void {
    const current = this.state.otlpConfig ?? {};
    const nextEndpoint = endpointUrl === undefined ? current.endpointUrl : endpointUrl.trim() || undefined;
    let nextSealed = current.sealedAuthHeader;
    if (authHeader === null) {
      nextSealed = undefined;
    } else if (typeof authHeader === 'string' && authHeader.trim()) {
      nextSealed = sealSecret(authHeader.trim());
    }
    this.state.otlpConfig = { endpointUrl: nextEndpoint, sealedAuthHeader: nextSealed };
    this.save();
  }

  getOtlpEndpoint(): string {
    return this.state.otlpConfig?.endpointUrl?.trim() || process.env.OTLP_ENDPOINT_URL?.trim() || '';
  }

  getOtlpCredentialSource(): 'vault' | 'env' | 'none' {
    if (this.state.otlpConfig?.sealedAuthHeader && unsealSecret(this.state.otlpConfig.sealedAuthHeader)) {
      return 'vault';
    }
    if (process.env.OTLP_AUTH_HEADER?.trim()) return 'env';
    return 'none';
  }

  getOtlpAuthHeader(): string | null {
    if (this.state.otlpConfig?.sealedAuthHeader) {
      const decrypted = unsealSecret(this.state.otlpConfig.sealedAuthHeader);
      if (decrypted) return decrypted;
    }
    return process.env.OTLP_AUTH_HEADER?.trim() || null;
  }

  getStorageStats(): {
    engine: 'sqlite-wal' | 'json-fallback';
    dbPath: string;
    auditRows: number;
    streamTurns: number;
  } {
    return {
      engine: 'sqlite-wal',
      dbPath: this.sqlite.dbPath,
      auditRows: this.state.auditLogs.length,
      streamTurns: this.sqlite.getStreamTurnsCount(),
    };
  }

  nextTaskKey(projectKey: string): string {
    this.state.taskSequence = (this.state.taskSequence ?? 0) + 1;
    const prefix = projectKey.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'KEP';
    return `${prefix}-${this.state.taskSequence}`;
  }

  addNotification(
    input: Omit<TeamNotification, 'id' | 'read' | 'createdAt' | 'archived'>,
  ): TeamNotification {
    const note: TeamNotification = {
      id: `ntf-${randomUUID().slice(0, 8)}`,
      title: input.title,
      body: input.body,
      severity: input.severity,
      linkView: input.linkView,
      projectId: input.projectId,
      source: input.source,
      entityType: input.entityType,
      entityId: input.entityId,
      assignedUserId: input.assignedUserId,
      mentionedUserIds: input.mentionedUserIds,
      read: false,
      archived: false,
      createdAt: nowIso(),
    };
    this.state.notifications.unshift(note);
    if (this.state.notifications.length > 100) {
      this.state.notifications.length = 100;
    }
    return note;
  }

  appendHerdrTerminalLines(session: HerdrSession, lines: HerdrTerminalLine[]): void {
    if (!Array.isArray(session.terminalBuffer)) session.terminalBuffer = [];
    for (const line of lines) {
      session.terminalBuffer.push({
        ...line,
        text: redactSecrets(line.text),
      });
    }
    if (session.terminalBuffer.length > 400) {
      session.terminalBuffer = session.terminalBuffer.slice(-400);
    }
    session.lastOutputAt = nowIso();
  }

  getHerdrTerminalLines(session: HerdrSession, limit = 120): HerdrTerminalLine[] {
    const buf = Array.isArray(session.terminalBuffer) ? session.terminalBuffer : [];
    return buf.slice(-Math.max(1, limit));
  }

  upsertHerdrMachine(machine: HerdrMachine): HerdrMachine {
    const idx = this.state.herdrMachines.findIndex((m) => m.id === machine.id || m.label === machine.label);
    if (idx === -1) {
      this.state.herdrMachines.push(machine);
    } else {
      this.state.herdrMachines[idx] = machine;
    }
    this.save();
    return machine;
  }

  deleteHerdrMachine(id: string): boolean {
    const idx = this.state.herdrMachines.findIndex((m) => m.id === id);
    if (idx === -1) return false;
    this.state.herdrMachines.splice(idx, 1);
    this.save();
    return true;
  }

  exportBackupSnapshot(): {
    engine: 'sqlite-wal' | 'json-fallback';
    exportedAt: string;
    bytes: number;
    snapshot: Record<string, unknown>;
  } {
    const clone = JSON.parse(JSON.stringify(this.state)) as Record<string, unknown>;
    if (Array.isArray(clone.users)) {
      clone.users = (clone.users as StoredUser[]).map((u) => this.toPublicUser(u));
    }
    if (Array.isArray(clone.integrations)) {
      clone.integrations = (clone.integrations as StoredIntegration[]).map((i) =>
        this.toPublicIntegration(i),
      );
    }
    if (Array.isArray(clone.modelRoutes)) {
      clone.modelRoutes = (clone.modelRoutes as ModelRoute[]).map(({ sealedSecret: _s, ...r }) => r);
    }
    if (Array.isArray(clone.installedMcpServers)) {
      clone.installedMcpServers = (clone.installedMcpServers as InstalledMcpServer[]).map(
        ({ sealedSecret: _s, ...m }) => m,
      );
    }
    if (Array.isArray(clone.installedPlugins)) {
      clone.installedPlugins = (clone.installedPlugins as InstalledPlugin[]).map(
        ({ sealedSecret: _s, ...p }) => p,
      );
    }
    if (clone.otlpConfig && typeof clone.otlpConfig === 'object') {
      const otlp = clone.otlpConfig as Record<string, unknown>;
      delete otlp.sealedAuthHeader;
    }
    const serialized = JSON.stringify(clone);
    return {
      engine: 'sqlite-wal',
      exportedAt: nowIso(),
      bytes: Buffer.byteLength(serialized, 'utf8'),
      snapshot: clone,
    };
  }
}
