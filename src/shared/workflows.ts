export type WorkflowValue =
  | null
  | boolean
  | number
  | string
  | WorkflowValue[]
  | { [key: string]: WorkflowValue };

export interface WorkflowNodeFieldSpec {
  key: string;
  label: string;
  required: boolean;
  options?: Array<{ value: string; label: string }>;
}

export interface WorkflowNodeSpec {
  type: string;
  label: string;
  category: string;
  description: string;
  version: number;
  permission: 'read' | 'write';
  input: 'json' | 'json-list' | null;
  output: 'json';
  fields: WorkflowNodeFieldSpec[];
}

export interface WorkflowNode {
  id: string;
  type: string;
  version: number;
  position: { x: number; y: number };
  config: Record<string, string>;
}

export interface WorkflowEdge {
  source: string;
  target: string;
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface WorkflowSchedule {
  intervalMinutes: number;
  version: number;
  actorId?: string;
  input: WorkflowValue;
  nextAt: string;
  nextRunAt?: string;
  enabled?: boolean;
  lastRunAt?: string;
}

export interface WorkflowVersion {
  number: number;
  publishedAt: string;
  graph: WorkflowGraph;
}

export interface WorkflowDefinition {
  id: string;
  projectId: string;
  name: string;
  revision: number;
  draft: WorkflowGraph;
  graph?: WorkflowGraph;
  versions: WorkflowVersion[];
  schedule?: WorkflowSchedule;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkflowSummary extends Omit<WorkflowDefinition, 'versions'> {
  versions: Array<{ number: number; publishedAt: string }>;
}

export interface WorkflowRunStep {
  id?: string;
  nodeId: string;
  type?: string;
  label?: string;
  status: 'running' | 'completed' | 'succeeded' | 'skipped' | 'failed' | 'cancelled';
  startedAt?: string;
  completedAt?: string;
  output?: WorkflowValue;
  error?: string;
  at: string;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  projectId?: string;
  version: number | null;
  revision?: number;
  mode?: 'test' | 'published';
  trigger?: string;
  actorId?: string;
  requestDigest?: string;
  retryOf?: string;
  resumedFromCheckpoint?: boolean;
  missionSessionId?: string;
  missionDelivery?: { paneId: string; acknowledgedAt: string };
  status: 'running' | 'completed' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted';
  startedAt: string;
  finishedAt?: string;
  completedAt?: string;
  input?: WorkflowValue;
  output?: WorkflowValue;
  error?: string;
  steps?: WorkflowRunStep[];
  events: WorkflowRunStep[];
}

export interface N8nDraft {
  id: string;
  projectId: string;
  name: string;
  externalId: string;
  editorUrl: string;
  webhookPath: string;
  createdAt?: string;
  updatedAt?: string;
  testedAt?: string;
  testExecutionId?: string;
  testVerifiedAt?: string;
  publishedAt?: string;
  test?: {
    versionId: string;
    executionId?: string;
    verifiedAt?: string;
    testedAt?: string;
    [key: string]: unknown;
  };
}

export function workflowParents(edges: readonly WorkflowEdge[]): Map<string, string[]> {
  const parents = new Map<string, string[]>();
  for (const edge of edges) {
    const list = parents.get(edge.target) ?? [];
    list.push(edge.source);
    parents.set(edge.target, list);
  }
  return parents;
}
