export type WorkflowJsonPrimitive = string | number | boolean | null;
export type WorkflowValue =
  | WorkflowJsonPrimitive
  | WorkflowValue[]
  | { [key: string]: WorkflowValue };

export interface WorkflowNodeFieldOption {
  value: string;
  label: string;
}

export interface WorkflowNodeField {
  key: string;
  label: string;
  required?: boolean;
  options?: WorkflowNodeFieldOption[];
}

export interface WorkflowNodeSpec {
  type: string;
  label: string;
  category: 'Triggers' | 'Engineering' | 'Control flow' | 'Data';
  description: string;
  version: 1;
  permission: string;
  input: null | 'json' | 'json-list';
  output: 'json';
  fields: WorkflowNodeField[];
}

export interface WorkflowNodeInstance {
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
  nodes: WorkflowNodeInstance[];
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

export interface WorkflowVersionSummary {
  number: number;
  publishedAt: string;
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

export interface WorkflowSummary {
  id: string;
  projectId: string;
  name: string;
  revision: number;
  draft: WorkflowGraph;
  versions: WorkflowVersionSummary[];
  schedule?: WorkflowSchedule;
}

export interface WorkflowRunEvent {
  id: string;
  at: string;
  nodeId: string;
  label: string;
  status: 'running' | 'succeeded' | 'skipped' | 'failed';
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
  status: 'running' | 'succeeded' | 'failed' | 'interrupted' | 'cancelled';
  requestDigest: string;
  retryOf?: string;
  resumedFromCheckpoint?: boolean;
  missionSessionId?: string;
  missionDelivery?: {
    paneId: string;
    acknowledgedAt: string;
  };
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
  publishedAt?: string;
  test?: {
    executionId: string;
    versionId: string;
    checkedAt: string;
  };
}

export function workflowParents(edges: WorkflowEdge[]): Map<string, string[]> {
  const parents = new Map<string, string[]>();
  for (const edge of edges) {
    const list = parents.get(edge.target);
    if (list) list.push(edge.source);
    else parents.set(edge.target, [edge.source]);
  }
  return parents;
}
