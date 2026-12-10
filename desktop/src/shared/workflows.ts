export type WorkflowValue =
  | null
  | boolean
  | number
  | string
  | WorkflowValue[]
  | { [key: string]: WorkflowValue };

export interface WorkflowNodeFieldOption {
  value: string;
  label: string;
}

export interface WorkflowNodeFieldSpec {
  key: string;
  label: string;
  required: boolean;
  options?: WorkflowNodeFieldOption[];
}

export interface WorkflowNodeSpec {
  type: string;
  label: string;
  category: string;
  description: string;
  version: 1;
  permission: 'read';
  input: 'json' | 'json-list' | null;
  output: 'json';
  fields: WorkflowNodeFieldSpec[];
}

export interface WorkflowGraphNode {
  id: string;
  type: string;
  version: 1;
  position: { x: number; y: number };
  config: Record<string, string>;
}

export interface WorkflowGraphEdge {
  source: string;
  target: string;
}

export interface WorkflowGraph {
  nodes: WorkflowGraphNode[];
  edges: WorkflowGraphEdge[];
}

export interface WorkflowSchedule {
  intervalMinutes: number;
  version: number;
  actorId: string;
  input: WorkflowValue;
  nextAt: string;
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
  versions: WorkflowVersion[];
  schedule?: WorkflowSchedule;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkflowSummary extends Omit<WorkflowDefinition, 'versions'> {
  versions: Array<{ number: number; publishedAt: string }>;
}

export interface WorkflowNodeEvent {
  id: string;
  at: string;
  nodeId: string;
  label: string;
  nodeType?: string;
  status: 'running' | 'succeeded' | 'failed' | 'skipped';
  output?: WorkflowValue;
  error?: string;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  projectId?: string;
  actorId: string;
  revision: number;
  version: number | null;
  status: 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted';
  trigger?: 'manual' | 'inbound' | 'scheduled' | 'retry' | 'mission';
  requestDigest?: string;
  retryOf?: string;
  resumedFromCheckpoint?: boolean;
  missionSessionId?: string;
  missionDelivery?: {
    paneId: string;
    acknowledgedAt: string;
  };
  input: WorkflowValue;
  output?: WorkflowValue;
  error?: string;
  startedAt: string;
  finishedAt?: string;
  endedAt?: string;
  events: WorkflowNodeEvent[];
}

export interface N8nDraft {
  id: string;
  projectId: string;
  name: string;
  externalId: string;
  editorUrl: string;
  webhookPath: string;
  createdAt?: string;
  test?: {
    executionId: string;
    versionId: string;
    checkedAt: string;
  };
  publishedAt?: string;
}

export function workflowParents(edges: readonly WorkflowGraphEdge[]): Map<string, string[]> {
  const parents = new Map<string, string[]>();
  for (const edge of edges) {
    const existing = parents.get(edge.target);
    if (existing) existing.push(edge.source);
    else parents.set(edge.target, [edge.source]);
  }
  return parents;
}
