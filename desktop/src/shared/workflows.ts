export type WorkflowNodeType = 'manual' | 'webhook' | 'schedule' | 'field' | 'condition' | 'http' | 'merge' | 'output' | string;

export interface WorkflowNodeSpec {
  type: WorkflowNodeType;
  label: string;
  category: 'Triggers' | 'Data' | 'Logic' | 'Actions' | 'Flow' | string;
  version: number;
  input: boolean;
  description?: string;
  fields?: Array<{
    key: string;
    label: string;
    type?: 'text' | 'select' | 'json' | 'number';
    options?: string[];
    placeholder?: string;
  }>;
}

export interface WorkflowNode {
  id: string;
  type: WorkflowNodeType;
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
  version: number;
  intervalMinutes: number;
  input: unknown;
  nextAt: string;
  enabled?: boolean;
}

export interface WorkflowVersion {
  version: number;
  graph: WorkflowGraph;
  publishedAt: string;
  publishedBy?: string;
}

export interface WorkflowSummary {
  id: string;
  projectId: string;
  name: string;
  revision: number;
  draft: WorkflowGraph;
  publishedVersion?: number;
  versions: WorkflowVersion[];
  schedule?: WorkflowSchedule;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowNodeEvent {
  nodeId: string;
  type: WorkflowNodeType;
  status: 'running' | 'succeeded' | 'failed' | 'skipped';
  output?: unknown;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  projectId: string;
  mode: 'test' | 'published';
  trigger?: 'manual' | 'inbound' | 'scheduled';
  version: number | null;
  status: 'running' | 'succeeded' | 'failed' | 'interrupted';
  input: unknown;
  events: WorkflowNodeEvent[];
  retryOf?: string;
  resumedFromCheckpoint?: boolean;
  missionSessionId?: string;
  startedAt: string;
  finishedAt?: string;
}

export interface N8nDraft {
  id: string;
  name: string;
  projectId?: string;
  nodes: unknown[];
  connections: Record<string, unknown>;
  createdAt: string;
  updatedAt?: string;
}

export function workflowParents(edges: WorkflowEdge[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const edge of edges) {
    const existing = map.get(edge.target) ?? [];
    existing.push(edge.source);
    map.set(edge.target, existing);
  }
  return map;
}
