export type WorkflowValue =
  | null
  | string
  | number
  | boolean
  | WorkflowValue[]
  | { [key: string]: WorkflowValue };

export interface WorkflowNodeField {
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
  version: 1;
  permission: string;
  input: null | 'json' | 'json-list';
  output: 'json';
  fields: WorkflowNodeField[];
}

export interface WorkflowNode {
  id: string;
  type: string;
  version: 1;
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
}

export interface WorkflowSummary extends Omit<WorkflowDefinition, 'versions'> {
  versions: Array<{ number: number; publishedAt: string }>;
}

export interface WorkflowRunEvent {
  id: string;
  at: string;
  nodeId: string;
  label: string;
  status: 'running' | 'succeeded' | 'failed' | 'skipped';
  output?: WorkflowValue;
  error?: string;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  actorId: string;
  revision: number;
  version: number | null;
  trigger?: 'manual' | 'scheduled' | 'inbound' | 'mission' | 'retry';
  status: 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted';
  requestDigest: string;
  missionSessionId?: string;
  missionDelivery?: { paneId: string; acknowledgedAt: string };
  retryOf?: string;
  resumedFromCheckpoint?: boolean;
  input?: WorkflowValue;
  startedAt: string;
  finishedAt?: string;
  events: WorkflowRunEvent[];
}

export interface N8nDraft {
  id: string;
  projectId: string;
  externalId: string;
  name: string;
  editorUrl: string;
  webhookPath: string;
  test?: {
    executionId: string;
    versionId: string;
    checkedAt: string;
  };
  publishedAt?: string;
}

export function workflowParents(edges: WorkflowGraph['edges']): Map<string, string[]> {
  const parents = new Map<string, string[]>();
  for (const edge of edges) {
    const existing = parents.get(edge.target);
    if (existing) {
      existing.push(edge.source);
    } else {
      parents.set(edge.target, [edge.source]);
    }
  }
  return parents;
}
