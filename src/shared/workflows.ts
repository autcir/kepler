export type WorkflowValue = null | boolean | number | string | WorkflowValue[] | { [key: string]: WorkflowValue };

export interface WorkflowNodeSpec {
  type: string;
  version: 1;
  label: string;
  description: string;
  category: 'Triggers' | 'Engineering' | 'Control flow' | 'Data';
  input: 'json' | 'json-list' | null;
  output: 'json';
  fields: { key: string; label: string; required: boolean; options?: { value: string; label: string }[] }[];
  permission: 'read';
}

export interface WorkflowGraph {
  nodes: {
    id: string;
    type: string;
    version: 1;
    position: { x: number; y: number };
    config: Record<string, string>;
  }[];
  edges: { source: string; target: string }[];
}

export function workflowParents(edges: WorkflowGraph['edges']): Map<string, string[]> {
  const parents = new Map<string, string[]>();
  for (const { source, target } of edges) {
    const incoming = parents.get(target);
    if (incoming) incoming.push(source);
    else parents.set(target, [source]);
  }
  return parents;
}

export interface N8nDraft {
  id: string;
  projectId: string;
  externalId: string;
  name: string;
  editorUrl: string;
  webhookPath: string;
  test?: { executionId: string; versionId: string; checkedAt: string };
  publishedAt?: string;
}

export interface WorkflowSchedule {
  intervalMinutes: number;
  nextAt: string;
  version: number;
  actorId: string;
  input: WorkflowValue;
}

export interface WorkflowDefinition {
  id: string;
  projectId: string;
  name: string;
  revision: number;
  schedule?: WorkflowSchedule;
  draft: WorkflowGraph;
  versions: { number: number; publishedAt: string; graph: WorkflowGraph }[];
}

export type WorkflowSummary = Omit<WorkflowDefinition, 'versions'> & {
  versions: Omit<WorkflowDefinition['versions'][number], 'graph'>[];
};

export interface WorkflowRun {
  id: string;
  workflowId: string;
  revision: number;
  version: number | null;
  actorId: string;
  status: 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted';
  requestDigest: string;
  trigger?: 'manual' | 'inbound' | 'scheduled' | 'retry' | 'mission';
  missionSessionId?: string;
  missionDelivery?: { paneId: string; acknowledgedAt: string };
  retryOf?: string;
  resumedFromCheckpoint?: boolean;
  input?: WorkflowValue;
  startedAt: string;
  finishedAt?: string;
  events: {
    id: string;
    at: string;
    nodeId: string;
    label: string;
    status: 'running' | 'succeeded' | 'failed' | 'skipped';
    output?: WorkflowValue;
    error?: string;
  }[];
}
