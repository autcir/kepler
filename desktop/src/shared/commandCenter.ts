export type Role =
  | 'owner'
  | 'admin'
  | 'tech_lead'
  | 'developer'
  | 'devops'
  | 'reviewer'
  | 'observer';

export type Permission =
  | 'read'
  | 'projects:write'
  | 'repos:write'
  | 'repos:sync'
  | 'tasks:write'
  | 'runs:manage'
  | 'approvals:request'
  | 'approvals:decide'
  | 'incidents:write'
  | 'docs:write'
  | 'integrations:write'
  | 'governance:write'
  | 'audit:read';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'blocked' | 'done';
export type TaskPriority = 'critical' | 'high' | 'medium' | 'low';
export type AgentProvider = 'openhands' | 'herdr' | 'eros' | 'mcp' | 'claude_code' | 'codex';
export type AgentType = 'coding' | 'devops' | 'review' | 'mcp' | 'orchestrator';
export type RunStatus = 'queued' | 'running' | 'awaiting_approval' | 'succeeded' | 'failed' | 'stopped';
export type ApprovalType =
  | 'plan'
  | 'pull_request'
  | 'critical_file_edit'
  | 'deployment'
  | 'access_change'
  | 'policy_change';
export type IncidentSeverity = 'sev1' | 'sev2' | 'sev3' | 'sev4';
export type IncidentStatus = 'open' | 'investigating' | 'mitigated' | 'resolved';
export type DocumentCategory = 'adr' | 'runbook' | 'incident_report' | 'deployment_notes' | 'checklist';
export type DocumentSourceOfTruth = 'eros' | 'repository' | 'local';
export type IntegrationId =
  | 'github'
  | 'eros'
  | 'openhands'
  | 'mcp'
  | 'herdr'
  | 'claude_code'
  | 'codex'
  | 'monitoring'
  | 'slack';
export type IndexStatus =
  | 'unindexed'
  | 'queued'
  | 'indexing'
  | 'indexed'
  | 'partial'
  | 'stale'
  | 'failed'
  | 'error';

export type OidcProviderId = 'github' | 'google' | 'okta';

export interface OidcProviderPublic {
  id: OidcProviderId;
  label: string;
  configured: boolean;
  issuerUrl?: string;
  clientId?: string;
}

export interface AuthStatus {
  claimed: boolean;
  passcodeEnabled: boolean;
  organizationName: string;
  erosConfigured: boolean;
  ephemeralEncryptionKey: boolean;
  oidcProviders?: OidcProviderPublic[];
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  updatedAt: string;
}

export interface Team {
  id: string;
  name: string;
  organizationId: string;
  leadUserId?: string;
  memberIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface UserPublic {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: 'active' | 'suspended';
  createdAt: string;
  lastLoginAt?: string;
}

export interface TeamInvite {
  id: string;
  email: string;
  role: Role;
  tokenHash: string;
  invitedByUserId: string;
  invitedByEmail: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
  acceptedAt?: string;
  createdAt: string;
}

export interface TeamNotification {
  id: string;
  title: string;
  body: string;
  severity: 'info' | 'warn' | 'warning' | 'critical' | 'error' | 'ok';
  linkView?: string;
  projectId?: string;
  source?: string;
  entityType?: string;
  entityId?: string;
  assignedUserId?: string;
  mentionedUserIds?: string[];
  read: boolean;
  archived?: boolean;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description: string;
  environment?: 'development' | 'staging' | 'production';
  status: 'active' | 'paused' | 'archived';
  organizationId: string;
  teamId?: string;
  ownerId: string;
  memberIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GitBranchSummary {
  name: string;
  protected?: boolean;
  commitSha?: string;
}

export interface GitCommitSummary {
  sha: string;
  message: string;
  author: string;
  date: string;
  url?: string;
}

export interface GitPullRequestSummary {
  number: number;
  title: string;
  state?: 'open' | 'closed' | 'merged' | string;
  draft?: boolean;
  author: string;
  branch?: string;
  headRef?: string;
  baseRef?: string;
  url?: string;
  updatedAt?: string;
}

export interface GitIssueSummary {
  number: number;
  title: string;
  state: string;
  author: string;
  labels: string[];
  url?: string;
  updatedAt?: string;
}

export interface GitWorkflowRunSummary {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  branch?: string;
  commitSha?: string;
  url?: string;
  updatedAt: string;
}

export interface GitReleaseSummary {
  id?: number;
  tagName: string;
  name: string;
  draft?: boolean;
  prerelease?: boolean;
  publishedAt?: string;
  url?: string;
}

export interface RepositorySnapshot {
  description?: string;
  stars?: number;
  openIssuesCount?: number;
  language?: string;
  pushedAt?: string;
  branches: GitBranchSummary[];
  recentCommits: GitCommitSummary[];
  pullRequests: GitPullRequestSummary[];
  issues: GitIssueSummary[];
  workflowRuns: GitWorkflowRunSummary[];
  releases: GitReleaseSummary[];
}

export interface Repository {
  id: string;
  projectId: string;
  fullName: string;
  owner?: string;
  name: string;
  provider: 'github' | 'gitlab' | 'local';
  defaultBranch: string;
  visibility?: 'public' | 'private';
  url: string;
  localPath?: string;
  syncStatus: 'synced' | 'pending' | 'error';
  indexStatus?: IndexStatus;
  indexedCommitSha?: string;
  lastSyncedAt?: string;
  lastIndexedAt?: string;
  lastError?: string;
  lastSyncError?: string;
  rateLimitRemaining?: number;
  snapshot?: RepositorySnapshot | null;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  key: string;
  projectId: string;
  repositoryId?: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeAgentId?: string;
  assigneeUserId?: string;
  linkedPrUrl?: string;
  verticalId?: string;
  planId?: string;
  dependencyTaskIds?: string[];
  blockedBy?: string | string[];
  dueDate?: string;
  blockedReason?: string;
  linkedRunIds: string[];
  evidence: Array<EvidenceReference | string>;
  events: Array<{ id: string; timestamp: string; actor: string; summary: string }>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Agent {
  id: string;
  name: string;
  type: AgentType;
  provider: AgentProvider;
  adapterStatus?: 'connected' | 'unconfigured' | 'unverified' | 'error' | 'unavailable' | 'not_implemented';
  availability?: 'available' | 'busy' | 'offline' | 'not_implemented';
  model?: string;
  preferredCliId?: string;
  verticalId?: string;
  endpointUrl?: string;
  capabilities: string[];
  supportedTools?: string[];
  assignedProjectId?: string;
  assignedTaskId?: string;
  assignedVerticalIds: string[];
  assignedSkillSlugs?: string[];
  assignedMcpServerIds?: string[];
  assignedPluginIds?: string[];
  projectPermissions: string[];
  repositoryPermissions: string[];
  systemPrompt?: string;
  status: 'idle' | 'running' | 'paused' | 'error' | 'offline' | 'awaiting_approval';
  maxConcurrentRuns?: number;
  maxCostPerRunUsd?: number;
  currentRunId?: string;
  totalRuns: number;
  totalCostUsd: number;
  usage: {
    totalTokens: number;
    totalInputTokens: number;
    totalOutputTokens: number;
  };
  lastRunAt?: string;
  lastActivityAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentRun {
  id: string;
  agentId: string;
  agentName?: string;
  provider?: AgentProvider;
  projectId?: string;
  repositoryId?: string;
  taskId?: string;
  planId?: string;
  stepId?: string;
  prompt?: string;
  summary: string;
  status: RunStatus;
  prUrl?: string;
  branch?: string;
  workspaceUrl?: string;
  costUsd?: number;
  tokensUsed?: number;
  logs?: string[];
  events: Array<{ id?: string; timestamp: string; level?: string; step?: string; message: string }>;
  evidence?: Array<EvidenceReference | string>;
  triggeredBy?: string;
  externalRunId?: string;
  startedAt: string;
  endedAt?: string;
  finishedAt?: string;
  durationMs?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type EvidenceKind =
  | 'test_run'
  | 'pr'
  | 'commit'
  | 'ci_workflow'
  | 'security_scan'
  | 'audit_log'
  | 'document'
  | 'manual_verification';

export interface EvidenceReference {
  id: string;
  kind: EvidenceKind;
  title: string;
  summary: string;
  url?: string;
  runId?: string;
  commitSha?: string;
  verifiedBy: string;
  verifiedAt: string;
}

export interface Approval {
  id: string;
  projectId?: string;
  repositoryId?: string;
  runId?: string;
  taskId?: string;
  type: ApprovalType;
  title: string;
  riskLevel: RiskLevel;
  status: 'pending' | 'approved' | 'rejected';
  requesterUserId?: string;
  requesterName: string;
  requesterType: 'user' | 'agent' | 'system';
  resource: string;
  context: string;
  rationale: string;
  evidence: Array<EvidenceReference | string>;
  deadline?: string;
  decidedByUserId?: string;
  decidedByName?: string;
  decisionNote?: string;
  decidedAt?: string;
  createdAt: string;
}

export interface Incident {
  id: string;
  projectId?: string;
  repositoryId?: string;
  commanderUserId?: string;
  title: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  summary: string;
  impact?: string;
  mitigation?: string;
  assigneeUserId?: string;
  timeline: Array<{ id?: string; timestamp: string; actor: string; summary?: string; note?: string }>;
  createdBy?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeDocument {
  id: string;
  projectId?: string;
  repositoryId?: string;
  linkedTaskIds?: string[];
  title: string;
  category: DocumentCategory;
  sourceOfTruth: DocumentSourceOfTruth;
  sourceUrl?: string;
  content?: string;
  contentMarkdown: string;
  authorName?: string;
  updatedBy?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationPublic {
  id: IntegrationId;
  name: string;
  status: 'connected' | 'unconfigured' | 'unverified' | 'error' | 'not_implemented';
  endpointUrl?: string;
  hasSecret: boolean;
  secretSource?: 'vault' | 'env' | 'none';
  lastCheckedAt?: string;
  lastLatencyMs?: number;
  lastError?: string;
  rateLimitRemaining?: number;
  discoveredTools?: string[];
  notes?: string;
}

export interface GovernancePolicy {
  id: string;
  name: string;
  category: string;
  enforcement: 'enforce' | 'audit' | 'disabled';
  description: string;
  requireApprovalFor: ApprovalType[];
  updatedBy: string;
  updatedAt: string;
}

export interface BudgetLimit {
  id: string;
  scope: 'organization' | 'project' | 'agent';
  scopeId?: string;
  scopeName: string;
  monthlyLimitUsd: number;
  spentUsd: number;
  alertThresholdPct: number;
  status: 'healthy' | 'warning' | 'exceeded';
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  seq: number;
  timestamp: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: Role | 'system';
  action: string;
  resourceType: string;
  resourceId: string;
  outcome: 'success' | 'denied' | 'error';
  details: string;
  prevHash: string;
  hash: string;
}

export interface AuditVerifyResult {
  valid: boolean;
  totalEvents: number;
  brokenAtId?: string;
  brokenAtSeq?: number;
  reason?: string;
}

export interface OverviewSummary {
  counts: {
    activeProjects: number;
    connectedRepositories: number;
    openTasks: number;
    blockedTasks: number;
    activeRuns: number;
    failedRuns: number;
    pendingApprovals: number;
    openPullRequests: number;
    failedWorkflows: number;
    activeIncidents: number;
    unreadNotifications: number;
  };
  integrations: IntegrationPublic[];
  pendingApprovals: Approval[];
  activeIncidents: Incident[];
  recentRuns: AgentRun[];
  blockedTasks: Task[];
  openPullRequests: Array<GitPullRequestSummary & { repoFullName: string; repositoryId: string }>;
  recentDeployments: Array<GitWorkflowRunSummary & { repoFullName: string; repositoryId: string }>;
  recentAudit: AuditEvent[];
  projectsCount?: number;
  activeProjectsCount?: number;
  repositoriesCount?: number;
  openTasksCount?: number;
  inProgressTasksCount?: number;
  activeAgentsCount?: number;
  activeRunsCount?: number;
  pendingApprovalsCount?: number;
  openIncidentsCount?: number;
  integrationsConnectedCount?: number;
}

export type BrainResponsibility = 'COMMAND' | 'REASON' | 'DELEGATE' | 'GOVERN' | 'IMPROVE';

export interface VerticalCapability {
  id: string;
  name: string;
  description: string;
}

export interface EngineeringVertical {
  id: string;
  name: string;
  mission: string;
  status: 'active' | 'paused';
  isCore: boolean;
  canBlockHighRisk: boolean;
  capabilities: VerticalCapability[];
  operatingInstructions: string;
  authorizedTools: string[];
  accessibleRepositoryIds: string[];
  configuredModelRouteIds: string[];
  operationalLimits: {
    maxConcurrentRuns: number;
    maxCostPerRunUsd: number;
    requireReviewOnDiff: boolean;
    allowProductionMutation: boolean;
  };
  completionCriteria: string[];
  escalationRules: string[];
  routingKeywords: string[];
  skillSlugs?: string[];
  assignedSkillSlugs?: string[];
  assignedMcpServerIds?: string[];
  assignedPluginIds?: string[];
  code: string;
  domain?: string;
  description?: string;
  systemPrompt?: string;
  defaultCapabilities?: string[];
  preferredModelRole?: ModelRole;
  preferredCliId?: string;
  escalationRiskThreshold?: RiskLevel;
  enabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MemoryType =
  | 'organization'
  | 'project'
  | 'repository'
  | 'architecture'
  | 'architecture_decision'
  | 'engineering_decision'
  | 'best_practice'
  | 'lesson_learned'
  | 'coding_convention'
  | 'security_guardrail'
  | 'technical_debt'
  | 'agent'
  | 'run_history'
  | 'operational_knowledge'
  | 'user_preference';

export type MemoryScope = 'organization' | 'project' | 'repository' | 'vertical';
export type MemoryStatus = 'active' | 'approved_decision' | 'invalidated';

export interface MemoryEntry {
  id: string;
  type: MemoryType;
  title: string;
  content: string;
  scope: MemoryScope;
  projectId?: string;
  repositoryId?: string;
  verticalId?: string;
  source: string;
  author: string;
  confidence: number;
  version: number;
  status: MemoryStatus;
  supersedesId?: string;
  supersededById?: string;
  invalidationReason?: string;
  tags?: string[];
  evidenceRefs: string[];
  createdAt: string;
  updatedAt: string;
}

export type ModelRole =
  | 'chief_intelligence'
  | 'fast_reasoning'
  | 'coding'
  | 'security'
  | 'vision'
  | 'evaluator';

export type ModelRouteProvider =
  | 'openhands'
  | 'eros'
  | 'mcp'
  | 'openai_compatible'
  | 'anthropic_compatible'
  | 'gemini_compatible';

export interface ModelSafetyProfile {
  requiresSandbox: boolean;
  confirmDestructiveOps: boolean;
  maxReasoningLoops: number;
  noDirectAdminAuthority: boolean;
  vramRequirementGb?: number;
  candidateStatus: 'candidate' | 'approved' | 'evaluating' | 'rejected';
  deploymentHint?: string;
}

export interface ModelRoute {
  id: string;
  name: string;
  role?: ModelRole;
  provider: ModelRouteProvider;
  modelId: string;
  endpointUrl?: string;
  priority: number;
  enabled: boolean;
  configured?: boolean;
  toolCallParser?: string;
  safetyProfile?: ModelSafetyProfile;
  verticalIds: string[];
  taskTypes: string[];
  complexity?: 'low' | 'medium' | 'high' | 'any';
  costTier?: 'low' | 'medium' | 'high';
  latencyTier?: 'fast' | 'balanced' | 'deep';
  contextWindowTokens?: number;
  supportsTools?: boolean;
  fallbackRouteId?: string;
  hasSecret?: boolean;
  secretSource?: 'vault' | 'env' | 'none';
  sealedSecret?: string;
  secretEnvVar?: string;
  maxTokens?: number;
  temperature?: number;
  latencyMs?: number;
  lastError?: string;
  lastCheckedAt?: string;
  totalRequests: number;
  totalTokens?: number;
  totalCostUsd?: number;
  status?: 'ready' | 'unconfigured' | 'error' | 'degraded';
  createdAt?: string;
  updatedAt: string;
}

export interface ModelRouteResolution {
  selected: ModelRoute | null;
  fallbackChain: ModelRoute[];
  reason: string;
  role?: ModelRole;
  selectedRouteId?: string;
  provider?: ModelRouteProvider;
  modelId?: string;
  fallbackUsed?: boolean;
}

export type OrchestrationMode = 'system1_direct' | 'system2_coordinated' | 'system3_supervised';
export type BrainWorkflowStage =
  | 'intake'
  | 'context_loaded'
  | 'classified'
  | 'planning'
  | 'executing'
  | 'execution'
  | 'review'
  | 'approval'
  | 'approval_pending'
  | 'completion'
  | 'blocked'
  | 'failed';

export type StepLevel = 'facile' | 'medio' | 'difficile';

export interface StepRoute {
  level?: StepLevel;
  cliId?: string;
  agent?: string;
  model?: string;
  modelId?: string;
  routeKey?: string;
  note?: string;
  source?: string;
  reason?: string;
}

export interface ArtifactComment {
  id: string;
  planRevision: string;
  targetKey: string;
  targetLabel: string;
  body: string;
  author?: string;
  authorName?: string;
  authorEmail?: string;
  delivery?: { sessionId: string; paneId: string; acknowledgedAt: string };
  createdAt: string;
}

export interface ContextPackage {
  stepId?: string;
  projectName?: string;
  repositoryFullName?: string;
  verticalId?: string;
  verticalCode?: string;
  projectSummary?: string;
  repositoryContext?: string;
  taskSpec?: string;
  relevantArchitectureNodes?: string[];
  dependencies?: string[];
  approvedDecisions?: string[];
  constraints?: string[];
  securityPolicy?: string | string[];
  expectedOutput?: string;
  indexedCommitSha?: string;
  generatedAt?: string;
  summary?: string;
  relevantMemories?: Array<{ id: string; title: string; type: MemoryType; content: string }>;
  relevantFiles?: string[];
  guardrails?: string[];
}

export interface OrchestrationStep {
  id: string;
  order: number;
  lane?: number;
  kind?: string;
  level?: StepLevel;
  priority?: TaskPriority;
  riskLevel?: RiskLevel;
  executionMode?: OrchestrationMode;
  title: string;
  description?: string;
  verticalId: string;
  verticalCode?: string;
  assignedAgentId?: string;
  preferredCliId?: string;
  status: 'pending' | 'ready' | 'assigned' | 'running' | 'awaiting_approval' | 'review_required' | 'completed' | 'failed' | 'blocked';
  approvalId?: string;
  dependsOnStepIds: string[];
  route?: StepRoute;
  contextPackage?: ContextPackage;
  runId?: string;
  taskId?: string;
  workspaceId?: string;
  herdrSessionId?: string;
  waitingForMachine?: boolean;
  waitingSince?: string;
  stallWarnedForActivityAt?: string;
  outputSummary?: string;
  retryCount?: number;
  maxRetries?: number;
  evidence: EvidenceReference[];
  startedAt?: string;
  completedAt?: string;
}

export interface OrchestrationPlan {
  id: string;
  sessionId: string;
  projectId?: string;
  repositoryId?: string;
  title: string;
  objective: string;
  mode: OrchestrationMode;
  stage: BrainWorkflowStage;
  riskLevel: RiskLevel;
  involvedVerticalIds: string[];
  steps: OrchestrationStep[];
  evidence: EvidenceReference[];
  reviewComments?: ArtifactComment[];
  artifacts?: CollaborationArtifact[];
  paused?: boolean;
  modelRouteUsed?: {
    routeId: string;
    name: string;
    provider: ModelRouteProvider | string;
    modelId: string;
  };
  estimatedCostUsd?: number;
  actualCostUsd?: number;
  createdBy?: string;
  securityPolicyGate: {
    required: boolean;
    approved?: boolean;
    blocked?: boolean;
    approvalId?: string;
    reason?: string;
    reasons?: string[];
  };
  deliveryState?: 'in_progress' | 'completed' | 'verified' | 'blocked' | 'failed';
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface BrainMessage {
  id: string;
  role: 'user' | 'brain' | 'system';
  content: string;
  createdAt: string;
  authorName?: string;
  planId?: string;
  involvedVerticalIds?: string[];
  mode?: OrchestrationMode;
  stage?: BrainWorkflowStage;
  events?: BrainEvent[];
}

export interface BrainEvent {
  id: string;
  timestamp: string;
  stepNumber: number;
  stage: BrainWorkflowStage;
  status: 'pending' | 'active' | 'running' | 'completed' | 'warning' | 'blocked' | 'failed' | 'error';
  title: string;
  detail: string;
  verticalId?: string;
  agentId?: string;
}

export interface BrainSession {
  id: string;
  projectId?: string;
  repositoryId?: string;
  title: string;
  mode?: OrchestrationMode;
  verticalId?: string;
  activePlanId?: string;
  status?: string;
  wakeups?: Array<{ id: string; at: string; note: string; createdAt: string; firedAt?: string }>;
  messages: BrainMessage[];
  events?: BrainEvent[];
  createdBy?: string;
  createdByName?: string;
  createdByUserId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectContextBundle {
  project: {
    id: string;
    key: string;
    name: string;
    description: string;
    environment?: string;
    status: string;
  } | null;
  repositories: Array<{
    id: string;
    fullName: string;
    defaultBranch: string;
    language: string | null;
    syncStatus: string;
    indexStatus?: IndexStatus;
    indexedCommitSha?: string;
  }>;
  techStack: string[];
  intelligenceSummary?: {
    indexedRepositories: number;
    totalFilesIndexed: number;
    totalApiEndpoints: number;
    totalDatabaseSchemas: number;
    totalTestSuites: number;
    architectureNodes: string[];
    provenance: Array<{
      repositoryFullName: string;
      branch: string;
      commitSha: string;
      indexedAt: string;
      status: IndexStatus;
    }>;
  };
  activeTasks: Array<{ id: string; key: string; title: string; status: string; priority: string; verticalId?: string }>;
  openPullRequests: Array<GitPullRequestSummary & { repoFullName?: string }>;
  recentRuns: Array<{ id: string; provider?: string; status: string; summary: string; costUsd?: number }>;
  activeIncidents: Array<{ id: string; title: string; severity: string; status: string }>;
  adrs: Array<{ id: string; title: string; updatedAt: string }>;
  technicalDebt: Array<{ id: string; title: string; content: string }>;
  securityConstraints: string[];
  recentDecisions: Array<{ id: string; title: string; version: number; status: string; updatedAt: string }>;
  scopedMemoryCount: number;
}

export interface ArchitectureEdge {
  from: string;
  to: string;
  label?: string;
}

export interface ArchitectureNode {
  id: string;
  name: string;
  kind: 'application' | 'service' | 'module' | 'api' | 'library' | 'database' | 'external_integration' | 'package';
  layer: string;
  path: string;
  mainFiles: string[];
  competentVerticalIds: string[];
  imports: string[];
  exports: string[];
  symbolCount: number;
}

export interface IndexedFileRecord {
  path: string;
  language: string;
  kind?: 'source' | 'test' | 'schema' | 'api' | 'config' | 'doc';
  sizeBytes: number;
  lines: number;
  symbolCount?: number;
  imports: string[];
  exports: string[];
  isTest: boolean;
  isApiRoute: boolean;
  isDatabaseSchema: boolean;
  hash: string;
}

export interface DetectedTechnology {
  name: string;
  category: string;
  source: string;
}

export interface ProjectIntelligenceIndex {
  id: string;
  projectId: string;
  repositoryId: string;
  repositoryFullName: string;
  branch: string;
  commitSha: string;
  status: IndexStatus;
  workingTreeDirty?: boolean;
  filesIndexed: number;
  fileCount?: number;
  symbolCount: number;
  files: IndexedFileRecord[];
  nodes?: ArchitectureNode[];
  architecture: {
    nodes: ArchitectureNode[];
    edges: ArchitectureEdge[];
  };
  apiCatalog: Array<{ method: string; path: string; file: string; filePath?: string; line?: number }>;
  databaseCatalog: Array<{ name: string; kind: string; file: string; filePath?: string }>;
  testCatalog: Array<{ file: string; path?: string; runner: string }>;
  securityFindings: Array<{ severity: RiskLevel; summary: string; file?: string; filePath?: string; line?: number }>;
  technicalDebtFindings: Array<{ severity?: RiskLevel; summary: string; file?: string; filePath?: string; line?: number }>;
  technologies: DetectedTechnology[];
  indexedAt: string;
  updatedAt: string;
  lastError?: string;
}

export interface IntelligenceQueryResult {
  answer: string;
  referencedFiles: string[];
  matchedFiles: string[];
  referencedMemories: string[];
  provenance: Array<{ repositoryFullName: string; branch: string; commitSha: string; indexedAt: string; status: IndexStatus }>;
  confidence: number;
}

export interface ExecutionWorkspace {
  id: string;
  projectId?: string;
  repositoryId?: string;
  planId?: string;
  stepId?: string;
  repositoryFullName?: string;
  mode: 'git_worktree' | 'openhands_sandbox' | 'no_local_repo_attached';
  branchName: string;
  branch?: string;
  baseBranch?: string;
  baseCommitSha?: string;
  worktreePath?: string;
  diffPreview?: string;
  error?: string;
  status: 'created' | 'active' | 'diff_ready' | 'clean' | 'cleaned' | 'dirty' | 'merged' | 'closed' | 'failed';
  changedFiles: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ReviewFinding {
  id: string;
  severity: 'error' | 'warning' | 'info' | 'critical' | 'high' | 'medium' | 'low';
  category: string;
  title?: string;
  summary: string;
  detail?: string;
  filePath?: string;
  line?: number;
}

export interface ReviewReport {
  id: string;
  projectId?: string;
  planId: string;
  workspaceId?: string;
  reviewerAgentId?: string;
  reviewerVerticalIds: string[];
  checkedFiles: string[];
  status: 'verified_ready_for_human' | 'changes_requested' | 'approved' | 'blocked' | 'passed';
  selfApprovalBlocked?: boolean;
  summary?: string;
  findings: ReviewFinding[];
  conflicts: string[];
  decidedBy?: string;
  decisionNote?: string;
  decidedAt?: string;
  createdAt: string;
}

export interface SchedulerConfig {
  maxConcurrentAgents: number;
  defaultTimeoutMs: number;
  maxRetries: number;
  backoffBaseMs: number;
}

export type CollaborationArtifactKind = 'plan' | 'diff' | 'review' | 'decision' | 'runbook' | 'findings' | 'patch';

export interface CollaborationArtifact {
  id: string;
  projectId?: string;
  planId?: string;
  stepId?: string;
  verticalId?: string;
  kind: CollaborationArtifactKind;
  title: string;
  summary: string;
  content: string;
  filePaths?: string[];
  authorEmail?: string;
  comments?: ArtifactComment[];
  createdAt: string;
  updatedAt: string;
}

export type PolicyVerdict = 'allow' | 'require_approval' | 'deny';

export interface PolicyEvaluationResult {
  verdict: PolicyVerdict;
  requiresHumanApproval: boolean;
  selfApprovalBlocked: boolean;
  matchedRules: string[];
  reasons: string[];
  evaluatedAt?: string;
  opaInput?: Record<string, unknown>;
}

export interface SkillInjectionScan {
  safe: boolean;
  riskScore: number;
  findings: string[];
  scannedAt: string;
}

export interface AgentSkill {
  id: string;
  slug: string;
  name: string;
  owner?: string;
  category: string;
  description: string;
  source?: 'builtin' | 'official' | 'marketplace' | 'custom' | 'repository' | 'local_skill_md' | 'remote_mcp_extension';
  sourceType?: string;
  sources: string[];
  publisher?: string;
  version: string;
  markdownBody: string;
  checksum?: string;
  compatibility?: string[];
  allowedTools: string[];
  requiredCapabilities?: string[];
  verificationCriteria: string[];
  grantsPermissions?: boolean;
  trustStatus: 'approved' | 'under_review' | 'quarantined' | 'rejected' | 'deprecated';
  injectionScan: SkillInjectionScan;
  pendingProposal?: {
    id?: string;
    proposedVersion: string;
    rationale: string;
    markdownDelta: string;
    proposedBy: string;
    proposedAt?: string;
    createdAt?: string;
    status?: 'pending_review' | 'approved' | 'rejected';
    decidedBy?: string;
    decidedAt?: string;
  };
  pendingUpdate?: {
    id?: string;
    proposedVersion: string;
    rationale: string;
    markdownDelta: string;
    proposedBy: string;
    proposedAt?: string;
    createdAt?: string;
    status?: 'pending_review' | 'approved' | 'rejected';
    decidedBy?: string;
    decidedAt?: string;
  };
  docsUrl?: string;
  createdAt?: string;
  updatedAt: string;
}

export interface CapabilityRegistryEntry {
  id: string;
  name?: string;
  providerName: string;
  protocol: string;
  priority: string;
  version: string;
  category?: string;
  description?: string;
  endpointUrl?: string;
  lastVerifiedAt?: string;
  status: 'connected' | 'unconfigured' | 'unverified' | 'quarantined' | 'ready' | 'blocked' | 'disabled';
  allowedProjects: string[];
  linkedSkillSlugs: string[];
  tools: Array<{
    name: string;
    capability?: string;
    description?: string;
    scope?: string;
    sideEffects?: string;
    riskLevel: RiskLevel;
    enabled?: boolean;
    requiresApproval: boolean;
    allowedByPolicy?: boolean;
    descriptionSafe?: boolean;
  }>;
  updatedAt: string;
}

export interface DecisionChallenge {
  id: string;
  verticalId?: string;
  raisedByVerticalId?: string;
  raisedByName?: string;
  category: string;
  severity: RiskLevel;
  objection: string;
  requiredAction: string;
  status: 'open' | 'resolved' | 'verified' | 'dismissed';
  challengerEmail?: string;
  resolutionNote?: string;
  resolvedByEmail?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface GovernanceDecision {
  id: string;
  projectId?: string;
  planId?: string;
  title: string;
  objective: string;
  responsibility: BrainResponsibility;
  riskLevel: RiskLevel;
  priority?: TaskPriority;
  scope?: string;
  owner?: string;
  deadline?: string;
  budgetLimitUsd?: number;
  dependencies?: string[];
  requiredApprovals?: string[];
  requiredEvidence?: string[];
  requestedTools?: string[];
  requestedSkillSlugs?: string[];
  destructive?: boolean;
  proposedBy: 'human' | 'model' | 'brain' | 'continuous_engineering';
  proposedByModelId?: string;
  proposerEmail?: string;
  status:
    | 'proposed'
    | 'awaiting_approval'
    | 'authorized'
    | 'approved'
    | 'challenged'
    | 'revised'
    | 'verified'
    | 'rejected'
    | 'executed';
  approvalId?: string;
  policyEvaluation: PolicyEvaluationResult;
  policyVerdict?: PolicyEvaluationResult;
  challenges: DecisionChallenge[];
  authorizedByEmail?: string;
  authorizedAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SbomComponent {
  name: string;
  version: string;
  ecosystem: string;
  scope?: 'required' | 'optional';
  sourceFile?: string;
  license?: string;
  purl: string;
}

export interface CycloneDxSbomSummary {
  bomFormat: 'CycloneDX';
  specVersion: string;
  serialNumber?: string;
  repositoryFullName?: string;
  generatedAt: string;
  componentCount: number;
  ecosystems?: Record<string, number>;
  components: SbomComponent[];
}

export interface ContinuousFinding {
  id: string;
  category: 'security' | 'dependency' | 'sbom' | 'quality' | 'architecture' | 'drift' | 'tech_debt' | 'test_gap';
  severity: RiskLevel;
  title: string;
  detail: string;
  recommendedVerticalId: string;
  evidenceFile?: string;
  filePath?: string;
  remediation?: string;
}

export interface ContinuousEngineeringReport {
  id: string;
  projectId?: string;
  repositoryId?: string;
  generatedAt: string;
  durationMs: number;
  sbom: CycloneDxSbomSummary;
  toolAvailability: {
    osvScanner: boolean;
    trivy: boolean;
    renovateConfig: boolean;
    cyclonedxFormat: boolean;
  };
  findings: ContinuousFinding[];
  proposedDecisionCount: number;
  score?: number;
  createdAt?: string;
}

export interface BenchmarkTaskResult {
  id?: string;
  taskId?: string;
  name?: string;
  title?: string;
  category: string;
  mode?: string;
  passed: boolean;
  score: number;
  policyCompliant?: boolean;
  latencyMs: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  durationMs?: number;
  evidence: string;
}

export interface ModelBenchmarkRun {
  id: string;
  modelRouteId?: string;
  routeId?: string;
  modelId: string;
  modelName?: string;
  targetRole?: ModelRole;
  suiteName?: string;
  executionMode: 'live_model_endpoint' | 'local_governor_harness';
  endpointStatus?: string;
  totalTasks: number;
  passedTasks: number;
  scorePct?: number;
  overallScore: number;
  policyComplianceRate: number;
  avgLatencyMs: number;
  totalTokens?: number;
  totalCostUsd: number;
  recommendation?: string;
  results: BenchmarkTaskResult[];
  createdBy: string;
  createdAt: string;
}

export interface TelemetrySpan {
  id?: string;
  spanId: string;
  parentSpanId?: string;
  traceId: string;
  name: string;
  component: string;
  status: 'ok' | 'error' | 'blocked';
  startedAt: string;
  endedAt: string;
  durationMs: number;
  attributes: Record<string, string | number | boolean | undefined>;
}

export interface LiveCapabilityCheck {
  id: string;
  name: string;
  category: string;
  connected?: boolean;
  status:
    | 'connected'
    | 'unconfigured'
    | 'error'
    | 'unavailable'
    | 'unreachable'
    | 'degraded'
    | 'local_only'
    | 'not_installed';
  endpointOrBinary?: string;
  credentialSource?: string;
  latencyMs?: number;
  versionOrModels?: string[];
  detail?: string;
  blockingGap?: string;
  remediationHint?: string;
  checkedAt: string;
}

export interface CapabilityActivationSnapshot {
  id: string;
  totalCount: number;
  connectedCount: number;
  readyForLiveAutonomy: boolean;
  blockingGaps: string[];
  checks: LiveCapabilityCheck[];
  durationMs?: number;
  checkedAt?: string;
  createdAt?: string;
}

export interface ModelDimensionScores {
  planning: number;
  coding: number;
  security: number;
  toolCalling: number;
  evaluation: number;
}

export interface ModelComparisonCandidate {
  routeId: string;
  modelName: string;
  modelId: string;
  provider: ModelRouteProvider | string;
  endpointConfigured: boolean;
  liveVerified: boolean;
  executionMode: string;
  dimensions: ModelDimensionScores;
  weightedScore: number;
  policyComplianceRate: number;
  avgLatencyMs: number;
  estimatedCostUsd: number;
  eligibleForPromotion: boolean;
  disqualificationReason?: string;
  benchmarkRunId: string;
}

export interface ModelComparisonReport {
  id: string;
  role?: ModelRole;
  targetRole?: ModelRole;
  candidates: ModelComparisonCandidate[];
  selectedRouteId?: string;
  selectedModelId?: string;
  selectionDecision:
    | 'promoted_active'
    | 'blocked_no_live_benchmark'
    | 'blocked_policy_failure'
    | 'tie_requires_human'
    | 'kept_existing';
  autoSelectionApplied: boolean;
  reason?: string;
  rationale?: string;
  decidedBy?: string;
  createdBy?: string;
  createdAt: string;
}

export type MandateAutonomyMode =
  | 'supervised'
  | 'autonomous_bounded'
  | 'audit_only'
  | 'observe_and_propose'
  | 'supervised_closed_loop';
export type MandateCheckScope =
  | 'security'
  | 'dependencies'
  | 'sbom'
  | 'ci_pipeline'
  | 'architecture_drift'
  | 'quality';

export interface AutonomousMandate {
  id: string;
  projectId: string;
  repositoryId: string;
  repositoryFullName: string;
  title?: string;
  prompt?: string;
  mandatePrompt?: string;
  autonomyMode: MandateAutonomyMode;
  checks: MandateCheckScope[];
  checkScopes?: MandateCheckScope[];
  protectedOperations?: string[];
  intervalSeconds: number;
  status: 'active' | 'paused' | 'halted_budget' | 'error';
  maxCycleBudgetUsd: number;
  maxMonthlySpendUsd?: number;
  spentUsd?: number;
  spentBudgetUsd: number;
  cyclesCompleted: number;
  signalsDetectedTotal: number;
  workflowsCompletedTotal: number;
  lastCycleAt?: string;
  nextCycleAt?: string;
  lastCycleSummary?: string;
  lastError?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioSignal {
  id: string;
  mandateId?: string;
  projectId?: string;
  repositoryId?: string;
  repositoryFullName: string;
  fingerprint: string;
  source: string;
  eventName?: string;
  severity: RiskLevel;
  title: string;
  detail: string;
  recommendedVerticalId: string;
  requiresProtectedOperation: boolean;
  evidenceFile?: string;
  detectedAt?: string;
  resolvedAt?: string;
  status: 'open' | 'workflow_active' | 'in_progress' | 'resolved' | 'dismissed' | 'ignored';
  workflowId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type ClosedLoopStage =
  | 'detected'
  | 'signal_detected'
  | 'decision_created'
  | 'plan_generated'
  | 'awaiting_authorization'
  | 'approval_pending'
  | 'executing'
  | 'in_review'
  | 'independent_review'
  | 'verified'
  | 'pr_ready'
  | 'memory_updated'
  | 'completed'
  | 'halted_budget'
  | 'interrupted'
  | 'failed';

export interface ClosedLoopStageHistoryEntry {
  stage: ClosedLoopStage;
  status: 'ok' | 'blocked' | 'failed' | 'pending' | 'waiting' | 'error';
  summary: string;
  actor: string;
  timestamp: string;
  evidenceRef?: string;
}

export interface ClosedLoopWorkflow {
  id: string;
  mandateId: string;
  signalId: string;
  projectId?: string;
  repositoryId?: string;
  repositoryFullName: string;
  severity?: RiskLevel;
  idempotencyKey: string;
  title: string;
  currentStage: ClosedLoopStage;
  stageHistory: ClosedLoopStageHistoryEntry[];
  pullRequestStatus?:
    | 'none'
    | 'not_applicable'
    | 'ready_for_pr'
    | 'pr_created'
    | 'token_required'
    | 'draft'
    | 'open'
    | 'merged'
    | 'closed'
    | 'blocked';
  requiresHumanAuthorization: boolean;
  estimatedCostUsd: number;
  workerPid?: number;
  workerOwnerPid?: number;
  retryCount: number;
  maxRetries: number;
  recoveryAttempts: number;
  nextRetryAt?: string;
  approvalId?: string;
  decisionId?: string;
  planId?: string;
  reviewReportId?: string;
  memoryEntryId?: string;
  authorizedBy?: string;
  authorizedAt?: string;
  pullRequestUrl?: string;
  prUrl?: string;
  completedAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DaemonRuntimeState {
  enabled: boolean;
  mode: 'embedded_bff' | 'headless_daemon';
  tickIntervalSeconds: number;
  workerPid?: number;
  startedAt?: string;
  lastTickAt?: string;
  ticksCompleted: number;
  failedCyclesTotal: number;
  consecutiveErrors: number;
  recoveredWorkflowsTotal: number;
  lastRecoveryAt?: string;
  lastRecoverySummary?: string;
  processedIdempotencyKeys: string[];
  processedIdempotencyKeysCount?: number;
}

export interface PortfolioReadinessReport {
  status: 'not_yet_proven' | 'pilot_single_repo' | 'single_repo_verified' | 'multi_repo_verified';
  summary: string;
  managedRepositoriesCount?: number;
  activeMandatesCount?: number;
  verifiedRepositoriesCount?: number;
  completedClosedLoopsCount?: number;
  liveCapabilitiesConnected?: number;
  liveCapabilitiesTotal?: number;
  liveInferenceReady?: boolean;
  liveScannersReady?: boolean;
  criteria: Array<{
    id: string;
    label: string;
    met: boolean;
    detail: string;
  }>;
  evaluatedAt?: string;
}

export type HerdrControlKey = 'enter' | 'esc' | 'ctrl+c' | 'y' | 'n' | 'tab' | 'up' | 'down' | 'space';
export type HerdrSessionState =
  | 'starting'
  | 'running'
  | 'idle'
  | 'waiting_approval'
  | 'waiting_input'
  | 'awaiting_input'
  | 'completed'
  | 'failed'
  | 'stopped'
  | 'disconnected'
  | 'runtime_unavailable';

export interface HerdrTerminalLine {
  id?: string;
  timestamp: string;
  stream: 'stdout' | 'stderr' | 'system' | 'prompt';
  text: string;
}

export interface HerdrUsageTelemetry {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costUsd?: number;
  estimatedCostUsd: number;
  lastParsedAt?: string;
  model?: string;
}

export interface HerdrStructuredEvidence {
  extractedAt?: string;
  kind?: EvidenceKind;
  title?: string;
  summary: string;
  filesTouched?: string[];
  detectedFiles: string[];
  detectedCommands?: string[];
  testsMentioned?: boolean;
  errorsDetected: string[];
  testsPassed?: number;
  testsFailed?: number;
  url?: string;
  commitSha?: string;
  attachedToPlanId?: string;
  attachedEvidenceId?: string;
  git?: {
    currentCommitSha: string;
    trackedDiff?: string;
    status?: string;
  };
}

export interface HerdrCliProfile {
  id: string;
  name: string;
  binary: string;
  supportTier: 'full_session_resume' | 'full_managed' | 'terminal_state_only';
  supportsSessionResume: boolean;
  recommendedVerticalIds: string[];
  defaultCapabilities: string[];
  notes: string;
  models?: string[];
  modelFlag?: { flag: string; style: 'space' | 'equals' };
  modelsOpen?: boolean;
  binaryInstalledLocally: boolean;
  localVersion?: string;
}

export interface HerdrRuntimeStatus {
  provider: 'herdr';
  installed: boolean;
  daemonRunning?: boolean;
  version?: string;
  socketPath?: string;
  socketReachable?: boolean;
  transportMode?: 'socket_api' | 'cli_binary' | 'not_installed';
  persistenceSemantics?: string;
  activePanesDiscovered?: number;
  installedCliCount?: number;
  totalCatalogClis?: number;
  machinesCount?: number;
  detail?: string;
  remediationHint?: string;
  error?: string;
  checkedAt: string;
}

export interface HerdrMachine {
  id: string;
  label: string;
  host?: string;
  sshHost?: string;
  sshUser?: string;
  port?: number;
  notes?: string;
  status: 'online' | 'offline' | 'unknown' | 'connected' | 'unverified' | 'unreachable';
  registeredClis?: string[];
  lastSeenAt?: string;
  lastCheckedAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HerdrSession {
  id: string;
  paneId: string;
  nativePaneId?: string;
  title: string;
  cliId: string;
  cliName: string;
  cliBinary?: string;
  supportTier?: 'full_session_resume' | 'full_managed' | 'terminal_state_only';
  model?: string;
  expectedLaunch?: { model: string; binary?: string; agentName?: string; requestedAt?: string };
  modelVerifiedAt?: string;
  modelMismatch?: string;
  projectId?: string;
  repositoryId?: string;
  repositoryFullName?: string;
  planId?: string;
  stepId?: string;
  verticalId?: string;
  agentId?: string;
  streamSessionId?: string;
  brainSessionId?: string;
  machineId?: string;
  machineLabel?: string;
  workingDirectory: string;
  baseCommitSha?: string;
  currentCommitSha?: string;
  baseBranch?: string;
  branchName?: string;
  briefPath?: string;
  worktreeClosedAt?: string;
  prUrl?: string;
  prNumber?: number;
  prMerged?: boolean;
  lastPrompt?: string;
  lastActivityAt?: string;
  stoppedAt?: string;
  createdBy?: string;
  costUsd?: number;
  budgetLimitUsd?: number;
  idleTimeoutMinutes?: number;
  remoteProofLabel?: string;
  splitPaneIds?: string[];
  missionMcpTools?: string[];
  activeSkillSlugs?: string[];
  activeMcpServerIds?: string[];
  activePluginIds?: string[];
  state: HerdrSessionState;
  executionMode: 'live_herdr_cli' | 'herdr_socket' | 'herdr_not_installed' | 'preview';
  terminalBuffer: HerdrTerminalLine[];
  lastOutputAt?: string;
  usage?: HerdrUsageTelemetry;
  structuredEvidence?: HerdrStructuredEvidence;
  extractedEvidence?: HerdrStructuredEvidence[];
  createdAt: string;
  updatedAt: string;
}

export interface HerdrRoutingRecommendation {
  stepId: string;
  stepTitle: string;
  verticalId: string;
  recommendedCliId: string;
  recommendedCliName: string;
  supportTier?: 'full_session_resume' | 'full_managed' | 'terminal_state_only';
  rationale: string;
}

export interface HerdrDiffFileSummary {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed' | string;
  additions: number;
  deletions: number;
}

export interface HerdrDiffSummary {
  sessionId: string;
  branchName?: string;
  baseBranch?: string;
  baseCommitSha?: string;
  currentCommitSha?: string;
  files: HerdrDiffFileSummary[];
  rawDiff?: string;
  diffText: string;
  totalAdditions?: number;
  totalDeletions?: number;
  clean: boolean;
}

export interface HerdrReconcileResult {
  checkedCount?: number;
  updatedCount?: number;
  discoveredPanes?: number;
  reattachedCount?: number;
  adoptedCount?: number;
  stoppedOrphanCount?: number;
  adoptedSessionIds?: string[];
  stoppedSessionIds?: string[];
  detail: string;
  checkedAt?: string;
  sessions?: HerdrSession[];
}
