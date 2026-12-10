export interface WorkflowNodeSpec {
  type: string;
  label: string;
  category: string;
  version: number;
  input: boolean;
  description?: string;
  fields?: Array<{
    name: string;
    label: string;
    type: 'text' | 'textarea' | 'number' | 'select';
    required?: boolean;
    options?: string[];
    placeholder?: string;
  }>;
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

export interface WorkflowSummary {
  id: string;
  projectId: string;
  name: string;
  revision: number;
  publishedRevision?: number;
  graph: WorkflowGraph;
  schedule?: {
    intervalMinutes: number;
    input: string;
    nextRunAt?: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowRun {
  id: string;
  workflowId: string;
  projectId: string;
  revision: number;
  mode: 'test' | 'published';
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';
  input: string;
  output?: unknown;
  error?: string;
  missionSessionId?: string;
  deliveredAt?: string;
  nodeStates?: Record<string, { status: string; output?: unknown; error?: string }>;
  startedAt: string;
  finishedAt?: string;
}

export interface N8nDraft {
  id: string;
  projectId: string;
  name: string;
  brief?: string;
  status: 'draft' | 'verified' | 'published';
  versionId?: string;
  lastExecutionId?: string;
  graph?: WorkflowGraph;
  createdAt: string;
  updatedAt: string;
}

export function workflowParents(edges: WorkflowEdge[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const edge of edges) {
    const existing = map.get(edge.target);
    if (existing) existing.push(edge.source);
    else map.set(edge.target, [edge.source]);
  }
  return map;
}
