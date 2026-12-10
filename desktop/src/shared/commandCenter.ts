// Canonical shared types for Kepler Command Center (frontend + BFF server).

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

export interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  updatedAt: string;
}

export interface Team {
  id: string;
  organizationId?: string;
  name: string;
  slug: string;
  leadUserId?: string;
  memberIds: string[];
  createdAt: string;
}

export interface UserPublic {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: 'active' | 'suspended';
  teamIds?: string[];
  createdAt: string;
  lastLoginAt?: string;
}

export interface TeamInvite {
  id: string;
  email: string;
  role: Role;
  invitedByUserId: string;
  invitedByEmail: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
  createdAt: string;
  acceptedAt?: string;
}

export interface OidcProviderPublic {
  id: 'github' | 'google' | 'okta';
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
  oidcProviders: OidcProviderPublic[];
}

export interface Project {
  id: string;
  organizationId: string;
  key: string;
  name: string;
  description: string;
  status: 'active' | 'paused' | 'archived';
  environment: 'production' | 'staging' | 'development';
  ownerId: string;
  memberIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type IndexStatus = 'unindexed' | 'indexing' | 'indexed' | 'stale' | 'error';

export interface GitBranchSummary {
  name: string;
  sha: string;
  protected: boolean;
}

export interface GitCommitSummary {
  sha: string;
  message: string;
  authorName: string;
  date: string;
  url?: string;
}

export interface GitPullRequestSummary {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed' | 'merged';
  author: string;
  branch: string;
  baseBranch: string;
  draft: boolean;
  url: string;
  updatedAt: string;
}

export interface GitIssueSummary {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  author: string;
  labels: string[];
  url: string;
  updatedAt: string;
}

export interface GitWorkflowRunSummary {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  branch: string;
  commitSha: string;
  url: string;
  updatedAt: string;
}

export interface GitReleaseSummary {
  id: number;
  tagName: string;
  name: string;
  prerelease: boolean;
  publishedAt: string;
  url: string;
}

export interface RepositorySnapshot {
  description?: string;
  defaultBranch: string;
  stars: number;
  openIssuesCount: number;
  branches: GitBranchSummary[];
  recentCommits: GitCommitSummary[];
  pullRequests: GitPullRequestSummary[];
  issues: GitIssueSummary[];
  workflowRuns: GitWorkflowRunSummary[];
  releases: GitReleaseSummary[];
  fetchedAt: string;
}

export interface Repository {
  id: string;
  projectId: string;
  provider: 'github' | 'local';
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  visibility: 'public' | 'private';
  url?: string;
  localPath?: string;
  syncStatus: 'synced' | 'error' | 'local' | 'pending';
  lastSyncedAt?: string;
  lastSyncError?: string;
  rateLimitRemaining?: number;
  snapshot: RepositorySnapshot | null;
  indexStatus?: IndexStatus;
  lastIndexedAt?: string;
  indexedCommitSha?: string;
  createdAt: string;
  updatedAt: string;
}

export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'blocked' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface Task {
  id: string;
  key: string;
  title: string;
  description: string;
  projectId: string;
  repositoryId?: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeUserId?: string;
  assigneeAgentId?: string;
  dependencyTaskIds: string[];
  blockedReason?: string;
  blockedBy?: string;
  dueDate?: string;
  linkedPrUrl?: string;
  linkedRunIds: string[];
  evidence: string[];
  events: Array<{
    id: string;
    timestamp: string;
    actor: string;
    summary: string;
  }>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type IntegrationId =
  | 'github'
  | 'eros'
  | 'openhands'
  | 'mcp'
  | 'herdr'
  | 'slack'
  | 'claude_code'
  | 'codex'
  | 'monitoring';

export interface IntegrationPublic {
  id: IntegrationId;
  name: string;
  description: string;
  status: 'connected' | 'unconfigured' | 'unverified' | 'error' | 'not_implemented';
  endpointUrl?: string;
  hasSecret: boolean;
  lastCheckedAt?: string;
  lastLatencyMs?: number;
  lastError?: string;
  discoveredTools?: string[];
  rateLimitRemaining?: number;
  notes?: string;
}

export type AgentProvider = 'openhands' | 'eros' | 'mcp' | 'herdr' | 'claude_code' | 'codex';
export type AgentType = 'coding' | 'review' | 'security' | 'devops' | 'architecture' | 'qa' | 'supervision';
export type RunStatus = 'queued' | 'running' | 'awaiting_approval' | 'succeeded' | 'failed' | 'stopped';

export interface Agent {
  id: string;
  name: string;
  type: AgentType;
  provider: AgentProvider;
  adapterStatus: IntegrationPublic['status'];
  model: string;
  capabilities: string[];
  supportedTools: string[];
  assignedVerticalIds: string[];
  assignedSkillSlugs: string[];
  assignedMcpServerIds: string[];
  assignedPluginIds: string[];
  preferredCliId?: string;
  maxConcurrentRuns?: number;
  maxCostPerRunUsd?: number;
  systemPrompt?: string;
  projectPermissions: string[];
  repositoryPermissions: string[];
  availability: 'available' | 'busy' | 'degraded' | 'offline' | 'not_implemented';
  usage: {
    totalTokens: number;
    totalInputTokens: number;
    totalOutputTokens: number;
  };
  status: 'idle' | 'running' | 'awaiting_approval' | 'error' | 'offline';
  assignedProjectId?: string;
  assignedTaskId?: string;
  endpointUrl?: string;
  currentRunId?: string;
  lastActivityAt?: string;
  lastError?: string;
  totalCostUsd: number;
  totalRuns: number;
  createdAt: string;
  updatedAt: string;
}

export interface AgentRun {
  id: string;
  externalRunId?: string;
  projectId?: string;
  repositoryId?: string;
  branch?: string;
  agentId: string;
  taskId?: string;
  provider: AgentProvider;
  status: RunStatus;
  summary: string;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  costUsd: number;
  workspaceUrl?: string;
  prUrl?: string;
  events: Array<{
    id: string;
    timestamp: string;
    level: 'info' | 'warn' | 'error';
    step?: string;
    message: string;
  }>;
  logs: string[];
  evidence: string[];
  triggeredBy: string;
}

export type ApprovalType =
  | 'plan'
  | 'deployment'
  | 'access_change'
  | 'critical_file_edit'
  | 'policy_change'
  | 'workflow_delivery'
  | 'budget_override'
  | 'skill_ingestion';

export interface Approval {
  id: string;
  type: ApprovalType;
  title: string;
  requesterName: string;
  requesterType: 'user' | 'agent';
  requesterUserId?: string;
  projectId?: string;
  repositoryId?: string;
  runId?: string;
  taskId?: string;
  resource: string;
  riskLevel: RiskLevel;
  context: string;
  rationale: string;
  evidence: string[];
  deadline?: string;
  status: 'pending' | 'approved' | 'rejected';
  decidedByUserId?: string;
  decidedByName?: string;
  decisionNote?: string;
  createdAt: string;
  decidedAt?: string;
}

export type IncidentSeverity = 'sev1' | 'sev2' | 'sev3' | 'sev4';
export type IncidentStatus = 'open' | 'investigating' | 'mitigated' | 'resolved';

export interface Incident {
  id: string;
  title: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  projectId?: string;
  repositoryId?: string;
  commanderUserId: string;
  summary: string;
  impact: string;
  timeline: Array<{
    id: string;
    timestamp: string;
    actor: string;
    note: string;
  }>;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export interface TeamNotification {
  id: string;
  source: 'system' | 'agent' | 'approval' | 'incident' | 'cicd' | 'governance';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  body: string;
  projectId?: string;
  entityType?: string;
  entityId?: string;
  assignedUserId?: string;
  mentionedUserIds: string[];
  read: boolean;
  archived: boolean;
  createdAt: string;
}

export type DocumentCategory = 'adr' | 'runbook' | 'architecture' | 'postmortem' | 'policy' | 'spec';
export type DocumentSourceOfTruth = 'local' | 'github' | 'eros' | 'confluence';

export interface KnowledgeDocument {
  id: string;
  title: string;
  category: DocumentCategory;
  sourceOfTruth: DocumentSourceOfTruth;
  sourceUrl?: string;
  projectId?: string;
  repositoryId?: string;
  linkedTaskIds: string[];
  contentMarkdown: string;
  authorName: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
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
  timestamp: string;
  actorUserId: string;
  actorEmail: string;
  actorRole: Role;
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
}

export interface EngineeringVertical {
  id: string;
  code: string;
  name: string;
  mission: string;
  status: 'active' | 'paused';
  isCore: boolean;
  canBlockHighRisk: boolean;
  capabilities: Array<{ id: string; name: string; description: string }>;
  operatingInstructions: string;
  authorizedTools: string[];
  accessibleRepositoryIds: string[];
  configuredModelRouteIds: string[];
  assignedSkillSlugs?: string[];
  operationalLimits: {
    maxConcurrentRuns: number;
    maxCostPerRunUsd: number;
    requireReviewOnDiff: boolean;
    allowProductionMutation: boolean;
  };
  completionCriteria: string[];
  escalationRules: string[];
  routingKeywords: string[];
  createdAt: string;
  updatedAt: string;
}

export type MemoryScope = 'organization' | 'project' | 'repository' | 'vertical';
export type MemoryStatus = 'active' | 'approved_decision' | 'invalidated';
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

export interface MemoryEntry {
  id: string;
  scope: MemoryScope;
  projectId?: string;
  repositoryId?: string;
  verticalId?: string;
  type: MemoryType;
  title: string;
  content: string;
  confidence: number;
  source: string;
  author: string;
  version: number;
  status: MemoryStatus;
  supersededById?: string;
  invalidationReason?: string;
  evidenceRefs: string[];
  createdAt: string;
  updatedAt: string;
}

export type ModelRouteProvider =
  | 'openhands'
  | 'eros'
  | 'mcp'
  | 'openai_compatible'
  | 'anthropic_compatible'
  | 'gemini_compatible';

export type ModelRole =
  | 'chief_intelligence'
  | 'fast_reasoning'
  | 'coding'
  | 'security'
  | 'vision'
  | 'evaluator';

export interface ModelRoute {
  id: string;
  name: string;
  provider: ModelRouteProvider;
  modelId: string;
  role?: ModelRole;
  endpointUrl?: string;
  toolCallParser?: string;
  safetyProfile?: {
    requiresSandbox: boolean;
    confirmDestructiveOps: boolean;
    maxReasoningLoops: number;
    noDirectAdminAuthority: boolean;
    vramRequirementGb?: number;
    candidateStatus: 'candidate' | 'approved' | 'rejected';
    deploymentHint?: string;
  };
  verticalIds: string[];
  taskTypes: string[];
  complexity: 'low' | 'medium' | 'high';
  costTier: 'low' | 'medium' | 'high';
  latencyTier: 'fast' | 'balanced' | 'deep';
  contextWindowTokens: number;
  supportsTools: boolean;
  enabled: boolean;
  priority: number;
  configured: boolean;
  totalRequests: number;
  totalTokens: number;
  totalCostUsd: number;
  updatedAt: string;
}

export interface ModelRouteResolution {
  selectedRoute: ModelRoute | null;
  reason: string;
  warnings: string[];
  candidatesConsidered: number;
}

export type OrchestrationMode = 'system1_direct' | 'system2_coordinated' | 'system3_supervised';
export type BrainWorkflowStage =
  | 'request_received'
  | 'context_loaded'
  | 'memory_retrieved'
  | 'routed_to_verticals'
  | 'awaiting_approval'
  | 'executing'
  | 'in_review'
  | 'completed'
  | 'blocked';

export interface EvidenceReference {
  id: string;
  kind: EvidenceKind;
  title: string;
  summary: string;
  url?: string;
  stepId?: string;
  addedBy: string;
  addedAt: string;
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

export interface ArtifactComment {
  id: string;
  planRevision: number;
  targetKey: string;
  targetLabel: string;
  body: string;
  authorName: string;
  authorEmail: string;
  createdAt: string;
  resolvedAt?: string;
}

export type StepLevel = 'leaf' | 'composite';

export interface StepRoute {
  provider: string;
  modelId: string;
  cliId?: string;
  cliName?: string;
  rationale?: string;
}

export interface OrchestrationStep {
  id: string;
  order: number;
  lane?: number;
  kind?: string;
  level?: StepLevel;
  title: string;
  description: string;
  verticalId: string;
  verticalCode: string;
  verticalName: string;
  dependsOnStepIds: string[];
  assignedAgentId?: string;
  assignedAgentName?: string;
  route?: StepRoute;
  workspaceId?: string;
  linkedRunId?: string;
  linkedTaskId?: string;
  status: 'pending' | 'queued' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'blocked';
  waitingForMachine?: boolean;
  waitingSince?: string;
  outputSummary?: string;
}

export interface CollaborationArtifact {
  id: string;
  kind: CollaborationArtifactKind;
  title: string;
  summary: string;
  verticalId?: string;
  stepId?: string;
  filePaths: string[];
  authorName: string;
  createdAt: string;
}

export type CollaborationArtifactKind =
  | 'architecture_note'
  | 'diff_summary'
  | 'review_feedback'
  | 'verification_report'
  | 'incident_note'
  | 'handoff';

export interface OrchestrationPlan {
  id: string;
  sessionId: string;
  projectId?: string;
  title: string;
  objective: string;
  mode: OrchestrationMode;
  stage: BrainWorkflowStage;
  riskLevel: RiskLevel;
  requiresApproval: boolean;
  approvalId?: string;
  securityPolicyBlocked: boolean;
  involvedVerticalIds: string[];
  selectedModelRouteId?: string;
  steps: OrchestrationStep[];
  evidence: EvidenceReference[];
  artifacts: CollaborationArtifact[];
  reviewComments?: ArtifactComment[];
  completionVerified: boolean;
  completionSummary?: string;
  deliverableUrl?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrainMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'brain' | 'system';
  content: string;
  verticalIds: string[];
  planId?: string;
  createdAt: string;
}

export interface BrainEvent {
  id: string;
  sessionId: string;
  planId?: string;
  type: string;
  stage: BrainWorkflowStage;
  summary: string;
  timestamp: string;
  actor: string;
  verticalCode?: string;
}

export interface BrainSession {
  id: string;
  title: string;
  projectId?: string;
  activePlanId?: string;
  messages: BrainMessage[];
  events: BrainEvent[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectContextBundle {
  project: Project | null;
  repositories: Repository[];
  openTasks: Task[];
  activeRuns: AgentRun[];
  pendingApprovals: Approval[];
  openIncidents: Incident[];
  recentDocuments: KnowledgeDocument[];
  memories: MemoryEntry[];
  verticals: EngineeringVertical[];
  modelRoutes: ModelRoute[];
  indexes: ProjectIntelligenceIndex[];
  assembledAt: string;
}

export interface DetectedTechnology {
  name: string;
  category: 'language' | 'framework' | 'database' | 'infra' | 'testing' | 'tooling' | 'runtime';
  confidence: number;
  evidenceFiles?: string[];
}

export interface ArchitectureNode {
  id: string;
  name?: string;
  label: string;
  kind: 'module' | 'service' | 'api' | 'database' | 'ui' | 'test';
  path?: string;
  dependencies?: string[];
  mainFiles?: string[];
  competentVerticalIds?: string[];
}

export interface ProjectIntelligenceIndex {
  id: string;
  projectId: string;
  repositoryId: string;
  repositoryFullName?: string;
  source?: 'local_fs' | 'github_api';
  status?: IndexStatus;
  commitSha?: string;
  filesIndexed: number;
  indexedFileCount?: number;
  skippedFileCount?: number;
  totalLinesOfCode?: number;
  symbolCount: number;
  apiEndpointsCount: number;
  databaseSchemasCount: number;
  testSuitesCount: number;
  debtFindingsCount: number;
  securityFindingsCount: number;
  technologies: DetectedTechnology[];
  architectureNodes: ArchitectureNode[];
  architecture?: { nodes: ArchitectureNode[] };
  files?: Array<{ path: string; kind: string; language: string }>;
  symbols?: Array<{
    name: string;
    kind: string;
    filePath: string;
    line: number;
    exported: boolean;
  }>;
  apiEndpoints?: Array<{
    method: string;
    path: string;
    filePath: string;
    line: number;
  }>;
  databaseSchemas?: Array<{
    name: string;
    kind: string;
    filePath: string;
    line: number;
  }>;
  testSuites?: Array<{
    filePath: string;
    framework: string;
    testCount: number;
  }>;
  debtFindings?: Array<{
    id: string;
    severity: 'low' | 'medium' | 'high';
    summary: string;
    filePath: string;
    line?: number;
  }>;
  securityFindings?: Array<{
    id: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    summary: string;
    filePath: string;
    line?: number;
  }>;
  excludePatterns?: string[];
  durationMs?: number;
  indexedAt: string;
  error?: string;
}

export interface IntelligenceQueryResult {
  projectId?: string;
  question: string;
  answer: string;
  sources?: Array<{ filePath: string; snippet: string; score: number }>;
  indexedCount?: number;
  citations?: Array<{
    source: string;
    title: string;
    excerpt: string;
    filePath?: string;
  }>;
  matchedSymbols?: Array<{ name: string; kind: string; filePath: string; line: number }>;
  matchedEndpoints?: Array<{ method: string; path: string; filePath: string; line: number }>;
  queriedAt?: string;
}

export interface SchedulerConfig {
  maxConcurrentSteps: number;
  autoAssignAgents: boolean;
  createWorkspacesOnSchedule: boolean;
  paused: boolean;
  updatedAt: string;
}

export interface ContextPackage {
  id: string;
  planId: string;
  stepId: string;
  verticalId: string;
  verticalCode: string;
  objective: string;
  projectSummary: string;
  relevantFiles: string[];
  relevantEndpoints: string[];
  relevantSymbols: string[];
  memories: Array<{ id: string; type: MemoryType; title: string; content: string }>;
  authorizedTools: string[];
  completionCriteria: string[];
  createdAt: string;
}

export interface ExecutionWorkspace {
  id: string;
  planId: string;
  stepId: string;
  repositoryId?: string;
  repoRootPath?: string;
  worktreePath?: string;
  branchName: string;
  mode: 'git_worktree' | 'virtual_branch';
  status: 'ready' | 'dirty' | 'clean' | 'cleaned' | 'error';
  changedFiles: string[];
  diffPreview?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewFinding {
  id: string;
  severity: 'info' | 'warning' | 'error';
  category: 'security' | 'conflict' | 'quality' | 'testing' | 'policy';
  filePath?: string;
  line?: number;
  summary: string;
}

export interface ReviewReport {
  id: string;
  planId: string;
  status: 'passed' | 'changes_requested' | 'approved_by_human' | 'rejected_by_human';
  selfApprovalBlocked: boolean;
  checkedFiles: string[];
  conflicts: string[];
  findings: ReviewFinding[];
  testsMissingNote?: string;
  summary: string;
  reviewerName: string;
  reviewerEmail?: string;
  decisionNote?: string;
  createdAt: string;
  decidedAt?: string;
}

export type BrainResponsibility =
  | 'strategy'
  | 'architecture'
  | 'coordination'
  | 'conflict_resolution'
  | 'continuous_engineering'
  | 'release_governance';

export type PolicyVerdict = 'allow' | 'require_approval' | 'deny';

export interface PolicyEvaluationResult {
  verdict: PolicyVerdict;
  allowed: boolean;
  requiresApproval: boolean;
  blockedBy: string[];
  reasons: string[];
  matchedPolicyIds: string[];
  evaluatedAt: string;
}

export interface DecisionChallenge {
  id: string;
  verticalId: string;
  verticalName: string;
  category: 'architecture' | 'security' | 'database' | 'qa' | 'release' | 'budget';
  severity: 'warning' | 'blocking';
  objection: string;
  requiredAction: string;
  status: 'open' | 'resolved';
  createdBy: string;
  createdAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface GovernanceDecision {
  id: string;
  title: string;
  objective: string;
  responsibility: BrainResponsibility;
  priority: TaskPriority;
  scope: string;
  projectId?: string;
  budgetLimitUsd: number;
  riskLevel: RiskLevel;
  destructive: boolean;
  requestedTools: string[];
  requestedSkillSlugs: string[];
  proposedBy: 'human' | 'brain' | 'model' | 'continuous_engineering';
  proposedByModelId?: string;
  policyEvaluation: PolicyEvaluationResult;
  challenges: DecisionChallenge[];
  status: 'proposed' | 'awaiting_approval' | 'approved' | 'rejected' | 'blocked';
  approvalId?: string;
  decidedBy?: string;
  decisionNote?: string;
  createdAt: string;
  decidedAt?: string;
}

export interface SkillInjectionScan {
  safe: boolean;
  clean?: boolean;
  riskScore: number;
  riskLevel?: RiskLevel;
  findings: string[];
  scannedAt: string;
}

export interface AgentSkill {
  id: string;
  slug: string;
  name: string;
  description: string;
  version: string;
  owner?: string;
  category: string;
  sourceType: 'built_in' | 'local_skill_md' | 'remote_mcp_extension';
  sourceUrl?: string;
  markdownBody: string;
  compatibility?: string[];
  allowedTools?: string[];
  extractedTools?: string[];
  verificationCriteria: string[];
  sources: string[];
  trustStatus: 'approved' | 'pending_review' | 'quarantined' | 'deprecated';
  approvalStatus?: 'approved' | 'pending_review' | 'quarantined' | 'deprecated';
  injectionScan: SkillInjectionScan;
  pendingUpdate?: {
    proposedVersion: string;
    rationale: string;
    markdownDelta: string;
    proposedBy: string;
    proposedAt: string;
    scan: SkillInjectionScan;
  };
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CapabilityRegistryEntry {
  id: string;
  providerName: string;
  protocol: 'mcp_http' | 'mcp_stdio' | 'rest_api' | 'github_api' | 'cli_fabric';
  priority: number;
  version: string;
  endpointUrl?: string;
  status: 'connected' | 'unconfigured' | 'error' | 'not_implemented';
  description: string;
  allowedProjects: string[];
  linkedSkillSlugs: string[];
  tools: Array<{
    name: string;
    description: string;
    riskLevel: RiskLevel;
    allowedByPolicy: boolean;
    requiresApproval: boolean;
  }>;
  updatedAt: string;
}

export interface SbomComponent {
  name: string;
  version: string;
  ecosystem: string;
  purl: string;
  scope: 'required' | 'optional';
  sourceFile: string;
}

export interface CycloneDxSbomSummary {
  bomFormat: 'CycloneDX';
  specVersion: string;
  serialNumber: string;
  generatedAt: string;
  componentCount: number;
  components: SbomComponent[];
}

export interface ContinuousFinding {
  id: string;
  category: 'security' | 'dependencies' | 'architecture_drift' | 'quality' | 'ci_pipeline';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  detail: string;
  filePath?: string;
  line?: number;
  remediationHint?: string;
}

export interface ContinuousEngineeringReport {
  id: string;
  projectId?: string;
  scannedAt: string;
  scannerAvailability: {
    osvScanner: boolean;
    trivy: boolean;
  };
  sbom: CycloneDxSbomSummary;
  findings: ContinuousFinding[];
  proposedDecisionIds: string[];
  summary: string;
}

export interface BenchmarkTaskResult {
  taskId: string;
  category: string;
  title: string;
  passed: boolean;
  score: number;
  latencyMs: number;
  notes: string;
}

export interface ModelBenchmarkRun {
  id: string;
  routeId: string;
  modelId: string;
  role: ModelRole;
  liveVerified: boolean;
  overallScore: number;
  policyComplianceRate: number;
  avgLatencyMs: number;
  estimatedCostUsd: number;
  results: BenchmarkTaskResult[];
  summary: string;
  executedAt: string;
}

export interface TelemetrySpan {
  id: string;
  traceId: string;
  name: string;
  component:
    | 'brain_router'
    | 'policy_engine'
    | 'capability_probe'
    | 'autonomous_daemon'
    | 'closed_loop'
    | 'benchmark'
    | 'herdr_fabric'
    | 'workflow';
  status: 'ok' | 'error' | 'blocked';
  durationMs: number;
  startedAt: string;
  endedAt: string;
  attributes: Record<string, string | number | boolean>;
}

export interface LiveCapabilityCheck {
  id: string;
  name: string;
  category: 'inference' | 'security_scanner' | 'observability' | 'control_plane' | 'execution_fabric';
  status: 'connected' | 'unconfigured' | 'unavailable' | 'error';
  latencyMs: number;
  endpointOrBinary?: string;
  detail: string;
  blocking: boolean;
  checkedAt: string;
}

export interface CapabilityActivationSnapshot {
  id: string;
  probedAt: string;
  connectedCount: number;
  totalCount: number;
  readyForLiveAutonomy: boolean;
  blockingGaps: string[];
  checks: LiveCapabilityCheck[];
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
  name: string;
  modelId: string;
  role: ModelRole;
  liveVerified: boolean;
  overallScore: number;
  weightedScore: number;
  policyComplianceRate: number;
  avgLatencyMs: number;
  estimatedCostUsd: number;
  dimensions: ModelDimensionScores;
  eligibleForPromotion: boolean;
  disqualificationReason?: string;
}

export interface ModelComparisonReport {
  id: string;
  targetRole: ModelRole;
  candidates: ModelComparisonCandidate[];
  selectionDecision:
    | 'promoted'
    | 'tie_requires_human_approval'
    | 'blocked_no_live_benchmark'
    | 'blocked_policy_failure';
  selectedRouteId?: string;
  selectedModelId?: string;
  rationale: string;
  evaluatedBy: string;
  evaluatedAt: string;
}

export type MandateAutonomyMode = 'supervised_pr' | 'auto_merge_low_risk' | 'advisory_only';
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
  title: string;
  mandatePrompt: string;
  autonomyMode: MandateAutonomyMode;
  status: 'active' | 'paused' | 'halted_budget';
  intervalSeconds: number;
  maxCycleBudgetUsd: number;
  spentBudgetUsd: number;
  checks: MandateCheckScope[];
  cyclesCompleted: number;
  signalsDetectedTotal: number;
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
  projectId: string;
  repositoryId: string;
  repositoryFullName: string;
  mandateId?: string;
  source: 'github_webhook' | 'continuous_scan' | 'ci_pipeline' | 'manual';
  eventName: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  fingerprint: string;
  title: string;
  detail: string;
  status: 'open' | 'in_workflow' | 'resolved' | 'dismissed';
  workflowId?: string;
  detectedAt: string;
  updatedAt: string;
}

export type ClosedLoopStage =
  | 'detected'
  | 'decision_created'
  | 'plan_generated'
  | 'awaiting_authorization'
  | 'executing'
  | 'in_review'
  | 'verified'
  | 'pr_ready'
  | 'memory_updated'
  | 'completed'
  | 'failed'
  | 'halted_budget'
  | 'blocked'
  | 'rejected';

export interface ClosedLoopWorkflow {
  id: string;
  idempotencyKey: string;
  mandateId: string;
  signalId: string;
  projectId: string;
  repositoryId: string;
  repositoryFullName: string;
  title: string;
  currentStage: ClosedLoopStage;
  decisionId?: string;
  planId?: string;
  approvalId?: string;
  reviewId?: string;
  prUrl?: string;
  estimatedCostUsd: number;
  recoveryAttempts: number;
  nextRetryAt?: string;
  lastError?: string;
  stageHistory: Array<{
    stage: ClosedLoopStage;
    status: 'ok' | 'waiting' | 'blocked' | 'error';
    summary: string;
    actor: string;
    timestamp: string;
    evidenceRef?: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface DaemonRuntimeState {
  enabled: boolean;
  mode: 'embedded_bff' | 'headless_daemon';
  status?: 'running' | 'paused' | 'stopped' | 'blocked';
  workerPid?: number;
  pid?: number;
  startedAt?: string;
  tickIntervalSeconds: number;
  totalTicks?: number;
  ticksCompleted: number;
  failedCyclesTotal: number;
  consecutiveErrors: number;
  lastTickAt?: string;
  lastTickSummary?: string;
  lastError?: string;
  interruptedRecoveredCount: number;
  processedIdempotencyKeys: string[];
}

export interface PortfolioReadinessReport {
  overallStatus: 'ready' | 'partial' | 'blocked';
  score: number;
  activeMandates: number;
  openSignals: number;
  activeWorkflows: number;
  awaitingAuthorization: number;
  completedWorkflows: number;
  blockingGaps: string[];
  summary: string;
  evaluatedAt: string;
}

export type HerdrControlKey = 'enter' | 'esc' | 'ctrl+c' | 'y' | 'n' | 'tab' | 'up' | 'down' | 'space';
export type HerdrSessionState =
  | 'starting'
  | 'running'
  | 'idle'
  | 'awaiting_approval'
  | 'completed'
  | 'stopped'
  | 'failed'
  | 'lost';

export interface HerdrCliProfile {
  id: string;
  name: string;
  binary: string;
  supportTier: 'full_session_resume' | 'native_dispatch' | 'experimental';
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
  installed: boolean;
  daemonRunning: boolean;
  socketPath: string;
  binaryPath?: string;
  version?: string;
  activePanes: number;
  detail: string;
  checkedAt: string;
}

export interface HerdrMachine {
  id: string;
  label: string;
  sshHost: string;
  sshUser?: string;
  port?: number;
  status: 'online' | 'unreachable' | 'unverified';
  activePanes: number;
  lastProbedAt?: string;
  lastError?: string;
  createdAt: string;
}

export interface HerdrTerminalLine {
  timestamp: string;
  stream: 'stdout' | 'stderr' | 'system';
  text: string;
}

export interface HerdrUsageTelemetry {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  costUsd?: number;
  durationMs?: number;
  model?: string;
  reportedAt: string;
}

export interface HerdrStructuredEvidence {
  summary: string;
  filesModified: string[];
  commandsRun: string[];
  testsMentioned: string[];
  errorsDetected: string[];
  exitHint?: 'success' | 'error' | 'awaiting_input' | 'unknown';
  capturedAt: string;
}

export interface HerdrSession {
  id: string;
  paneId: string;
  cliId: string;
  cliName: string;
  supportTier: HerdrCliProfile['supportTier'];
  executionMode: 'local' | 'remote_ssh' | 'simulated_offline';
  machineLabel?: string;
  projectId?: string;
  repositoryId?: string;
  workingDirectory: string;
  branchName?: string;
  baseCommitSha?: string;
  baseBranch?: string;
  remoteProofLabel?: string;
  expectedLaunch?: string;
  briefPath?: string;
  streamSessionId?: string;
  brainSessionId?: string;
  planId?: string;
  stepId?: string;
  verticalId?: string;
  agentId?: string;
  title: string;
  state: HerdrSessionState;
  lastActivityAt: string;
  stoppedAt?: string;
  prUrl?: string;
  prNumber?: number;
  prMerged?: boolean;
  budgetLimitUsd?: number;
  terminalBuffer: HerdrTerminalLine[];
  terminalLines?: HerdrTerminalLine[];
  usageTelemetry?: HerdrUsageTelemetry;
  structuredEvidence?: HerdrStructuredEvidence;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface HerdrRoutingRecommendation {
  stepId: string;
  stepTitle: string;
  verticalId: string;
  verticalCode: string;
  recommendedCliId: string;
  recommendedCliName: string;
  reason: string;
  binaryInstalledLocally: boolean;
}

export interface HerdrReconcileResult {
  checkedCount: number;
  aliveCount: number;
  lostCount: number;
  completedCount: number;
  reconciledAt: string;
  notes: string[];
}

export interface HerdrDiffFileSummary {
  path: string;
  status: string;
  additions: number;
  deletions: number;
}

export interface HerdrDiffSummary {
  branchName?: string;
  baseBranch?: string;
  baseCommitSha?: string;
  aheadCommits: number;
  files: HerdrDiffFileSummary[];
  rawDiff: string;
  statSummary: string;
  clean: boolean;
  error?: string;
}
