import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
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
  EngineeringVertical,
} from '../shared/commandCenter';
import { CURATED_PLUGIN_CATALOG, type InstalledMcpServer, type InstalledPlugin, type KeplerJsonHook } from '../shared/storeCatalog';
import { createDefaultVerticals } from './brain/verticals';
import { createSpecialistSkills } from './brain/specialistSkills';
import { createDefaultModelRoleRoutes } from './governor/benchmarkHarness';
import { createDefaultAgentSkills, createDefaultCapabilities } from './governor/skillsCatalog';
import { decryptSecret, encryptSecret, hashPassword, redactSecrets } from './security';
import { KeplerSqliteAdapter } from './sqliteStore';

export class WorkspaceWriteConflict extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkspaceWriteConflict';
  }
}

export interface StoredUser extends UserPublic {
  passwordHash: string;
}

export interface StoredWorkflowRecord {
  id: string;
  projectId: string;
  name: string;
  revision: number;
  publishedRevision?: number;
  versions: Array<{
    version: number;
    revision: number;
    graph: {
      nodes: Array<{ id: string; type: string; version: number; position: { x: number; y: number }; config: Record<string, string> }>;
      edges: Array<{ source: string; target: string }>;
    };
    publishedAt: string;
  }>;
  graph: {
    nodes: Array<{ id: string; type: string; version: number; position: { x: number; y: number }; config: Record<string, string> }>;
    edges: Array<{ source: string; target: string }>;
  };
  schedule?: {
    version: number;
    revision: number;
    intervalMinutes: number;
    input: unknown;
    nextAt: string;
    nextRunAt?: string;
  } | null;
  missionGrants?: Array<{ id: string; missionId: string; paneId: string; createdAt: string }>;
  n8nDrafts?: Array<{
    id: string;
    projectId: string;
    name: string;
    brief?: string;
    status: 'draft' | 'verified' | 'published';
    versionId?: string;
    lastExecutionId?: string;
    createdAt: string;
    updatedAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface StoredWorkflowRunRecord {
  id: string;
  workflowId: string;
  projectId: string;
  revision: number;
  version: number | null;
  mode: 'test' | 'published';
  trigger: 'manual' | 'inbound' | 'scheduled';
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted';
  input: unknown;
  output?: unknown;
  error?: string;
  retryOf?: string;
  resumedFromCheckpoint?: boolean;
  missionSessionId?: string;
  deliveredAt?: string;
  events: Array<{
    nodeId: string;
    nodeType: string;
    status: 'running' | 'succeeded' | 'failed' | 'skipped';
    output?: unknown;
    error?: string;
    timestamp: string;
  }>;
  nodeStates?: Record<string, { status: string; output?: unknown; error?: string }>;
  startedAt: string;
  finishedAt?: string;
}

export interface CommandCenterState {
  schemaVersion: number;
  organization: Organization;
  teams: Team[];
  users: StoredUser[];
  teamInvites: TeamInvite[];
  projects: Project[];
  repositories: Repository[];
  taskSeqByProject: Record<string, number>;
  tasks: Task[];
  agents: Agent[];
  runs: AgentRun[];
  approvals: Approval[];
  incidents: Incident[];
  notifications: TeamNotification[];
  documents: KnowledgeDocument[];
  integrations: IntegrationPublic[];
  policies: GovernancePolicy[];
  budgets: BudgetLimit[];
  auditLogs: AuditEvent[];
  verticals: EngineeringVertical[];
  brainSessions: BrainSession[];
  orchestrationPlans: OrchestrationPlan[];
  memoryEntries: MemoryEntry[];
  modelRoutes: ModelRoute[];
  projectIndexes: ProjectIntelligenceIndex[];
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
  herdrSessions: HerdrSession[];
  herdrMachines: HerdrMachine[];
  verticalCliBindings: Record<string, string>;
  installedMcpServers: InstalledMcpServer[];
  installedPlugins: InstalledPlugin[];
  jsonHooks: KeplerJsonHook[];
  workflows: StoredWorkflowRecord[];
  workflowRuns: StoredWorkflowRunRecord[];
  otlpConfig: { endpointUrl?: string };
  secretsVault: Record<string, string>;
}

const DEFAULT_TS = '2026-01-01T00:00:00.000Z';

function createDefaultIntegrations(): IntegrationPublic[] {
  return [
    {
      id: 'github',
      name: 'GitHub',
      description: 'Connect GitHub repositories, branches, PRs, issues, and CI workflows.',
      status: 'unconfigured',
      hasSecret: false,
    },
    {
      id: 'openhands',
      name: 'OpenHands Runtime',
      description: 'Remote cloud software engineering runtime over REST API.',
      status: 'unconfigured',
      hasSecret: false,
    },
    {
      id: 'eros',
      name: 'EROS Engine',
      description: 'Policy and engineering governance plane integration.',
      status: 'unconfigured',
      hasSecret: false,
    },
    {
      id: 'mcp',
      name: 'Model Context Protocol Gateway',
      description: 'HTTPS remote MCP tool endpoint.',
      status: 'unconfigured',
      hasSecret: false,
    },
    {
      id: 'slack',
      name: 'Slack Alerts',
      description: 'Deliver operational alerts and approval requests to Slack webhooks.',
      status: 'unconfigured',
      hasSecret: false,
    },
    {
      id: 'claude_code',
      name: 'Claude Code Integration',
      description: 'Managed natively through the Herdr multi-CLI execution fabric.',
      status: 'not_implemented',
      hasSecret: false,
    },
    {
      id: 'codex',
      name: 'Codex Integration',
      description: 'Managed natively through the Herdr multi-CLI execution fabric.',
      status: 'not_implemented',
      hasSecret: false,
    },
    {
      id: 'monitoring',
      name: 'External Monitoring',
      description: 'Use OpenTelemetry OTLP settings in Capabilities for trace export.',
      status: 'not_implemented',
      hasSecret: false,
    },
  ];
}

function createDefaultInstalledPlugins(): InstalledPlugin[] {
  const builtin = CURATED_PLUGIN_CATALOG.filter((p) => p.builtIn);
  return builtin.map((p) => ({
    id: `plg-builtin-${p.slug}`,
    slug: p.slug,
    name: p.name,
    publisher: p.publisher,
    version: p.version,
    description: p.description,
    category: p.category,
    source: 'builtin',
    enabled: true,
    configured: true,
    hasSecret: false,
    setupRequired: p.setupRequired,
    capabilities: p.capabilities,
    permissions: p.permissions ?? [],
    installedAt: DEFAULT_TS,
    updatedAt: DEFAULT_TS,
  }));
}

function createInitialState(): CommandCenterState {
  const ts = new Date().toISOString();
  const specialistSkills = createSpecialistSkills();
  const defaultSkills = createDefaultAgentSkills();
  return {
    schemaVersion: 2,
    organization: {
      id: 'org-kepler',
      name: 'Kepler Engineering',
      slug: 'kepler',
      createdAt: ts,
      updatedAt: ts,
    },
    teams: [
      {
        id: 'team-core',
        name: 'Core Engineering',
        slug: 'core',
        memberIds: [],
        createdAt: ts,
      },
    ],
    users: [],
    teamInvites: [],
    projects: [],
    repositories: [],
    taskSeqByProject: {},
    tasks: [],
    agents: [],
    runs: [],
    approvals: [],
    incidents: [],
    notifications: [],
    documents: [],
    integrations: createDefaultIntegrations(),
    policies: [],
    budgets: [],
    auditLogs: [],
    verticals: createDefaultVerticals(ts),
    brainSessions: [],
    orchestrationPlans: [],
    memoryEntries: [],
    modelRoutes: createDefaultModelRoleRoutes(),
    projectIndexes: [],
    workspaces: [],
    reviewReports: [],
    governanceDecisions: [],
    agentSkills: [...defaultSkills, ...specialistSkills],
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
      status: 'paused',
      tickIntervalSeconds: 60,
      totalTicks: 0,
      pid: process.pid,
    },
    herdrSessions: [],
    herdrMachines: [],
    verticalCliBindings: {
      'v01-architecture': 'claude-code',
      'v02-backend': 'claude-code',
      'v03-frontend': 'codex-cli',
      'v04-security': 'opencode',
      'v05-devops': 'claude-code',
      'v06-database': 'claude-code',
      'v07-qa': 'codex-cli',
      'v08-performance': 'claude-code',
      'v09-code-review': 'claude-code',
      'v10-ux': 'codex-cli',
      'v11-documentation': 'gemini-cli',
      'v12-release': 'claude-code',
    },
    installedMcpServers: [],
    installedPlugins: createDefaultInstalledPlugins(),
    jsonHooks: [],
    workflows: [],
    workflowRuns: [],
    otlpConfig: {},
    secretsVault: {},
  };
}

function computeAuditHash(entry: Omit<AuditEvent, 'hash'>): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        id: entry.id,
        timestamp: entry.timestamp,
        actorUserId: entry.actorUserId,
        actorEmail: entry.actorEmail,
        actorRole: entry.actorRole,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        outcome: entry.outcome,
        details: entry.details,
        prevHash: entry.prevHash,
      }),
    )
    .digest('hex');
}

export class CommandCenterStore {
  readonly filePath: string;
  readonly sqlite: KeplerSqliteAdapter;
  private state: CommandCenterState;

  constructor(filePath: string) {
    this.filePath = filePath;
    const sqlitePath = filePath === ':memory:' ? ':memory:' : filePath.replace(/\.json$/i, '') + '.sqlite';
    this.sqlite = new KeplerSqliteAdapter(sqlitePath);
    this.state = this.load();
  }

  private load(): CommandCenterState {
    const base = createInitialState();
    if (this.filePath !== ':memory:' && existsSync(this.filePath)) {
      try {
        const raw = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<CommandCenterState>;
        const merged: CommandCenterState = {
          ...base,
          ...raw,
          integrations: Array.isArray(raw.integrations) && raw.integrations.length > 0 ? raw.integrations : base.integrations,
          verticals: Array.isArray(raw.verticals) && raw.verticals.length > 0 ? raw.verticals : base.verticals,
          agentSkills: Array.isArray(raw.agentSkills) && raw.agentSkills.length > 0 ? raw.agentSkills : base.agentSkills,
          capabilities: Array.isArray(raw.capabilities) && raw.capabilities.length > 0 ? raw.capabilities : base.capabilities,
          modelRoutes: Array.isArray(raw.modelRoutes) && raw.modelRoutes.length > 0 ? raw.modelRoutes : base.modelRoutes,
          installedPlugins:
            Array.isArray(raw.installedPlugins) && raw.installedPlugins.length > 0
              ? raw.installedPlugins
              : base.installedPlugins,
          daemonState: raw.daemonState ? { ...base.daemonState, ...raw.daemonState, pid: process.pid } : base.daemonState,
          verticalCliBindings: raw.verticalCliBindings ? { ...base.verticalCliBindings, ...raw.verticalCliBindings } : base.verticalCliBindings,
          otlpConfig: raw.otlpConfig ?? {},
          secretsVault: raw.secretsVault ?? {},
        };
        // Reconcile any workflow runs that were actively running before process restart/crash.
        if (Array.isArray(merged.workflowRuns)) {
          for (const run of merged.workflowRuns) {
            if (run.status === 'running' || run.status === 'queued') {
              run.status = 'interrupted';
            }
          }
        }
        return merged;
      } catch {
        return base;
      }
    }
    return base;
  }

  getState(): CommandCenterState {
    return this.state;
  }

  save(): void {
    if (this.filePath === ':memory:') return;
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    renameSync(tmp, this.filePath);
  }

  saveWorkflowState(patch: {
    workflows?: StoredWorkflowRecord[];
    workflowRuns?: StoredWorkflowRunRecord[];
  }): void {
    if (patch.workflows !== undefined) this.state.workflows = patch.workflows;
    if (patch.workflowRuns !== undefined) this.state.workflowRuns = patch.workflowRuns;
    this.save();
  }

  toPublicUser(user: StoredUser): UserPublic {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    };
  }

  createUser(input: { email: string; name: string; password: string; role: Role }): StoredUser {
    const user: StoredUser = {
      id: `usr-${randomUUID().slice(0, 10)}`,
      email: input.email.trim().toLowerCase(),
      name: input.name.trim(),
      role: input.role,
      status: 'active',
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(input.password),
    };
    this.state.users.push(user);
    if (this.state.teams[0] && !this.state.teams[0].memberIds.includes(user.id)) {
      this.state.teams[0].memberIds.push(user.id);
    }
    this.save();
    return user;
  }

  nextTaskKey(projectKey: string): string {
    const normalized = projectKey.trim().toUpperCase() || 'PRJ';
    const next = (this.state.taskSeqByProject[normalized] ?? 0) + 1;
    this.state.taskSeqByProject[normalized] = next;
    return `${normalized}-${next}`;
  }

  appendAudit(input: Omit<AuditEvent, 'id' | 'timestamp' | 'prevHash' | 'hash'>): AuditEvent {
    const prev = this.state.auditLogs[0];
    const prevHash = prev ? prev.hash : 'GENESIS';
    const base: Omit<AuditEvent, 'hash'> = {
      id: `aud-${randomUUID().slice(0, 12)}`,
      timestamp: new Date().toISOString(),
      ...input,
      details: redactSecrets(input.details),
      prevHash,
    };
    const event: AuditEvent = {
      ...base,
      hash: computeAuditHash(base),
    };
    this.state.auditLogs.unshift(event);
    if (this.state.auditLogs.length > 1000) {
      this.state.auditLogs.length = 1000;
    }
    this.save();
    return event;
  }

  verifyAuditChain(): AuditVerifyResult {
    const logs = this.state.auditLogs;
    if (logs.length === 0) {
      return { valid: true, totalEvents: 0 };
    }
    // Stored newest-first (unshift), so oldest is last index.
    for (let i = logs.length - 1; i >= 0; i -= 1) {
      const entry = logs[i];
      const expectedPrev = i === logs.length - 1 ? 'GENESIS' : logs[i + 1].hash;
      if (entry.prevHash !== expectedPrev) {
        return {
          valid: false,
          totalEvents: logs.length,
          brokenAtId: entry.id,
          reason: 'prevHash mismatch',
        };
      }
      const expectedHash = computeAuditHash({
        id: entry.id,
        timestamp: entry.timestamp,
        actorUserId: entry.actorUserId,
        actorEmail: entry.actorEmail,
        actorRole: entry.actorRole,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        outcome: entry.outcome,
        details: entry.details,
        prevHash: entry.prevHash,
      });
      if (entry.hash !== expectedHash) {
        return {
          valid: false,
          totalEvents: logs.length,
          brokenAtId: entry.id,
          reason: 'Entry hash tampered',
        };
      }
    }
    return { valid: true, totalEvents: logs.length };
  }

  addNotification(input: Omit<TeamNotification, 'id' | 'read' | 'archived' | 'createdAt'>): TeamNotification {
    const notification: TeamNotification = {
      id: `ntf-${randomUUID().slice(0, 10)}`,
      ...input,
      read: false,
      archived: false,
      createdAt: new Date().toISOString(),
    };
    this.state.notifications.unshift(notification);
    if (this.state.notifications.length > 300) {
      this.state.notifications.length = 300;
    }
    return notification;
  }

  private setVaultSecret(vaultKeyName: string, secret: string | null): void {
    if (!secret) {
      delete this.state.secretsVault[vaultKeyName];
    } else {
      this.state.secretsVault[vaultKeyName] = encryptSecret(secret);
    }
  }

  private getVaultSecret(vaultKeyName: string): string | null {
    const encrypted = this.state.secretsVault[vaultKeyName];
    if (!encrypted) return null;
    return decryptSecret(encrypted);
  }

  setIntegrationSecret(id: IntegrationId, secret: string | null): void {
    this.setVaultSecret(`integration:${id}`, secret);
  }

  getIntegrationSecret(id: IntegrationId): string | null {
    const stored = this.getVaultSecret(`integration:${id}`);
    if (stored) return stored;
    if (id === 'github') return process.env.GITHUB_TOKEN?.trim() || null;
    if (id === 'slack') return process.env.SLACK_WEBHOOK_URL?.trim() || null;
    return null;
  }

  toPublicIntegration(integration: IntegrationPublic): IntegrationPublic {
    return {
      ...integration,
      hasSecret: Boolean(this.getVaultSecret(`integration:${integration.id}`)),
    };
  }

  getPublicIntegrations(): IntegrationPublic[] {
    return this.state.integrations.map((i) => this.toPublicIntegration(i));
  }

  setModelRouteSecret(routeId: string, secret: string | null): void {
    this.setVaultSecret(`model_route:${routeId}`, secret);
  }

  getModelRouteSecret(routeId: string): string | null {
    return this.getVaultSecret(`model_route:${routeId}`);
  }

  getModelRouteSecretSource(routeId: string): 'vault' | 'env' | 'none' {
    if (this.getVaultSecret(`model_route:${routeId}`)) return 'vault';
    const route = this.state.modelRoutes.find((r) => r.id === routeId);
    if (route?.provider === 'gemini_compatible' && process.env.GEMINI_API_KEY?.trim()) return 'env';
    if (route?.provider === 'anthropic_compatible' && process.env.ANTHROPIC_API_KEY?.trim()) return 'env';
    if (route?.provider === 'openai_compatible' && (process.env.OPENAI_API_KEY?.trim() || process.env.INKLING_VLLM_API_KEY?.trim())) return 'env';
    return 'none';
  }

  setMcpServerSecret(serverId: string, secret: string | null): void {
    this.setVaultSecret(`mcp_server:${serverId}`, secret);
  }

  getMcpServerSecret(serverId: string): string | null {
    return this.getVaultSecret(`mcp_server:${serverId}`);
  }

  setPluginSecret(pluginId: string, secret: string | null): void {
    this.setVaultSecret(`plugin:${pluginId}`, secret);
  }

  getPluginSecret(pluginId: string): string | null {
    return this.getVaultSecret(`plugin:${pluginId}`);
  }

  setOtlpConfig(endpointUrl?: string, authHeader?: string): void {
    if (endpointUrl !== undefined) {
      this.state.otlpConfig.endpointUrl = endpointUrl.trim() || undefined;
    }
    if (authHeader !== undefined) {
      this.setVaultSecret('otlp:auth_header', authHeader.trim() || null);
    }
    this.save();
  }

  getOtlpEndpoint(): string | undefined {
    return this.state.otlpConfig.endpointUrl?.trim() || process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() || undefined;
  }

  getOtlpAuthHeader(): string | null {
    return this.getVaultSecret('otlp:auth_header') || process.env.OTEL_EXPORTER_OTLP_HEADERS?.trim() || null;
  }

  getOtlpCredentialSource(): 'vault' | 'env' | 'none' {
    if (this.getVaultSecret('otlp:auth_header') || this.state.otlpConfig.endpointUrl) return 'vault';
    if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() || process.env.OTEL_EXPORTER_OTLP_HEADERS?.trim()) return 'env';
    return 'none';
  }

  appendHerdrTerminalLines(session: HerdrSession, lines: HerdrTerminalLine[]): void {
    if (!Array.isArray(session.terminalLines)) session.terminalLines = [];
    for (const line of lines) {
      session.terminalLines.push({
        ...line,
        text: redactSecrets(line.text),
      });
    }
    if (session.terminalLines.length > 1000) {
      session.terminalLines = session.terminalLines.slice(-1000);
    }
    session.updatedAt = new Date().toISOString();
  }

  getHerdrTerminalLines(session: HerdrSession, limit = 250): HerdrTerminalLine[] {
    const lines = session.terminalLines ?? [];
    if (lines.length <= limit) return lines;
    return lines.slice(-limit);
  }

  upsertHerdrMachine(machine: HerdrMachine): HerdrMachine {
    const idx = this.state.herdrMachines.findIndex((m) => m.id === machine.id);
    if (idx >= 0) this.state.herdrMachines[idx] = machine;
    else this.state.herdrMachines.unshift(machine);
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

  getStorageStats(): {
    engine: 'sqlite-wal' | 'json-fallback';
    dbPath: string;
    auditRows: number;
    streamTurns: number;
  } {
    return {
      engine: this.sqlite.engine,
      dbPath: this.sqlite.dbPath,
      auditRows: this.state.auditLogs.length,
      streamTurns: this.sqlite.getStreamTurnsCount(),
    };
  }

  exportBackupSnapshot(): Record<string, unknown> {
    const copy: Record<string, unknown> = {
      ...this.state,
      secretsVault: '[REDACTED]',
      users: this.state.users.map((u) => this.toPublicUser(u)),
      integrations: this.getPublicIntegrations(),
    };
    return copy;
  }
}
