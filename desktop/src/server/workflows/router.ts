import { randomUUID } from 'node:crypto';
import express, { type Router } from 'express';
import {
  workflowParents,
  type N8nDraft,
  type WorkflowEdge,
  type WorkflowGraph,
  type WorkflowNode,
  type WorkflowNodeEvent,
  type WorkflowNodeSpec,
  type WorkflowRun,
  type WorkflowSummary,
} from '../../shared/workflows';
import {
  type AuthedRequest as AuthedWorkflowRequest,
  nowIso,
  paramStr,
  type RouterHelpers,
  str,
} from '../routerHelpers';
import { redactSecrets, validateAndResolveExternalUrl } from '../security';
import type { CommandCenterStore } from '../store';

export type WorkflowRouterHelpers = RouterHelpers;

export const WORKFLOW_NODE_SPECS: WorkflowNodeSpec[] = [
  {
    type: 'manual',
    label: 'Manual Trigger',
    category: 'Triggers',
    version: 1,
    input: false,
    description: 'Starts the workflow manually with a JSON payload.',
    fields: [],
  },
  {
    type: 'webhook',
    label: 'Inbound Webhook',
    category: 'Triggers',
    version: 1,
    input: false,
    description: 'Receives authenticated inbound events for published workflows.',
    fields: [],
  },
  {
    type: 'schedule',
    label: 'Interval Schedule',
    category: 'Triggers',
    version: 1,
    input: false,
    description: 'Runs a published workflow on a fixed interval.',
    fields: [],
  },
  {
    type: 'field',
    label: 'Extract Field',
    category: 'Data',
    version: 1,
    input: true,
    description: 'Extracts a named field from the upstream JSON object.',
    fields: [{ key: 'name', label: 'Field name', type: 'text', placeholder: 'result' }],
  },
  {
    type: 'condition',
    label: 'Condition Branch',
    category: 'Logic',
    version: 1,
    input: true,
    description: 'Evaluates an equality/contains/truthy rule on an upstream field.',
    fields: [
      { key: 'name', label: 'Field name', type: 'text', placeholder: 'status' },
      { key: 'operator', label: 'Operator', type: 'select', options: ['equal', 'not_equal', 'contains', 'truthy'] },
      { key: 'expected', label: 'Expected value', type: 'text', placeholder: 'true' },
    ],
  },
  {
    type: 'http',
    label: 'HTTP Request',
    category: 'Actions',
    version: 1,
    input: true,
    description: 'Performs an SSRF-validated outbound HTTPS request.',
    fields: [
      { key: 'method', label: 'Method', type: 'select', options: ['GET', 'POST'] },
      { key: 'url', label: 'URL', type: 'text', placeholder: 'https://api.example.com/hook' },
    ],
  },
  {
    type: 'merge',
    label: 'Merge Branches',
    category: 'Flow',
    version: 1,
    input: true,
    description: 'Collects non-skipped upstream outputs into an array.',
    fields: [],
  },
  {
    type: 'output',
    label: 'Workflow Output',
    category: 'Flow',
    version: 1,
    input: true,
    description: 'Captures the terminal workflow output value.',
    fields: [],
  },
];

const TRIGGER_TYPES = new Set(['manual', 'webhook', 'schedule']);

function parseWorkflowInput(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    return JSON.parse(trimmed);
  } catch {
    return raw;
  }
}

function parseExpectedValue(raw: string | undefined): unknown {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  try {
    return JSON.parse(trimmed);
  } catch {
    return raw;
  }
}

function validateGraphStructure(graph: unknown): { ok: true; nodeCount: number; graph: WorkflowGraph } | { ok: false; error: string } {
  if (!graph || typeof graph !== 'object') {
    return { ok: false, error: 'Workflow graph must be an object.' };
  }
  const rawNodes = (graph as { nodes?: unknown }).nodes;
  const rawEdges = (graph as { edges?: unknown }).edges;
  if (!Array.isArray(rawNodes) || rawNodes.length === 0) {
    return { ok: false, error: 'Workflow graph must include at least one node.' };
  }
  if (!Array.isArray(rawEdges)) {
    return { ok: false, error: 'Workflow graph must include an edges array.' };
  }

  const nodes: WorkflowNode[] = [];
  const nodeMap = new Map<string, WorkflowNode>();
  for (const rawNode of rawNodes) {
    if (!rawNode || typeof rawNode !== 'object') {
      return { ok: false, error: 'Invalid workflow node.' };
    }
    const n = rawNode as Partial<WorkflowNode>;
    const id = str(n.id, 100);
    const type = str(n.type, 40);
    if (!id || !type) {
      return { ok: false, error: 'Each workflow node requires an id and type.' };
    }
    if (nodeMap.has(id)) {
      return { ok: false, error: `Duplicate workflow node id "${id}".` };
    }
    const cleanNode: WorkflowNode = {
      id,
      type,
      version: typeof n.version === 'number' ? n.version : 1,
      position:
        n.position && typeof n.position.x === 'number' && typeof n.position.y === 'number'
          ? { x: n.position.x, y: n.position.y }
          : { x: 0, y: 0 },
      config:
        n.config && typeof n.config === 'object'
          ? Object.fromEntries(
              Object.entries(n.config as Record<string, unknown>).map(([k, v]) => [k, typeof v === 'string' ? v : String(v ?? '')]),
            )
          : {},
    };
    nodes.push(cleanNode);
    nodeMap.set(id, cleanNode);
  }

  const edges: WorkflowEdge[] = [];
  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  for (const id of nodeMap.keys()) {
    adj.set(id, []);
    inDegree.set(id, 0);
  }

  for (const rawEdge of rawEdges) {
    if (!rawEdge || typeof rawEdge !== 'object') {
      return { ok: false, error: 'Invalid workflow edge.' };
    }
    const source = str((rawEdge as WorkflowEdge).source, 100);
    const target = str((rawEdge as WorkflowEdge).target, 100);
    if (!nodeMap.has(source) || !nodeMap.has(target)) {
      return { ok: false, error: `Edge references unknown node (${source} -> ${target}).` };
    }
    if (source === target) {
      return { ok: false, error: 'Self-loop edges are not allowed in workflow graphs.' };
    }
    edges.push({ source, target });
    adj.get(source)!.push(target);
    inDegree.set(target, (inDegree.get(target) ?? 0) + 1);
  }

  // Acyclic check via Kahn's algorithm
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  let visitedCount = 0;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    visitedCount += 1;
    for (const nxt of adj.get(cur) ?? []) {
      const nextDeg = (inDegree.get(nxt) ?? 0) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }
  if (visitedCount !== nodes.length) {
    return { ok: false, error: 'Workflow graph contains a cycle.' };
  }

  const triggers = nodes.filter((n) => TRIGGER_TYPES.has(n.type));
  const outputs = nodes.filter((n) => n.type === 'output');
  if (triggers.length === 0) {
    return { ok: false, error: 'Workflow graph requires at least one trigger node.' };
  }
  if (outputs.length === 0) {
    return { ok: false, error: 'Workflow graph requires an output node.' };
  }

  // Reachability from triggers to output
  const reachable = new Set<string>();
  const bfs = triggers.map((t) => t.id);
  for (const id of bfs) reachable.add(id);
  while (bfs.length > 0) {
    const cur = bfs.shift()!;
    for (const nxt of adj.get(cur) ?? []) {
      if (!reachable.has(nxt)) {
        reachable.add(nxt);
        bfs.push(nxt);
      }
    }
  }
  const hasConnectedOutput = outputs.some((o) => reachable.has(o.id));
  if (!hasConnectedOutput) {
    return { ok: false, error: 'At least one output node must be reachable from a trigger node.' };
  }

  return { ok: true, nodeCount: nodes.length, graph: { nodes, edges } };
}

function topologicalOrder(graph: WorkflowGraph): WorkflowNode[] {
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of graph.nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of graph.edges) {
    adj.get(e.source)!.push(e.target);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }
  const queue = graph.nodes.filter((n) => (inDegree.get(n.id) ?? 0) === 0).map((n) => n.id);
  const order: WorkflowNode[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const node = nodeById.get(id);
    if (node) order.push(node);
    for (const nxt of adj.get(id) ?? []) {
      const deg = (inDegree.get(nxt) ?? 0) - 1;
      inDegree.set(nxt, deg);
      if (deg === 0) queue.push(nxt);
    }
  }
  return order;
}

export function createWorkflowRouter(store: CommandCenterStore, helpers: WorkflowRouterHelpers): Router {
  const router = express.Router();
  const { requirePerm, canAccessProjectId } = helpers;

  function persistRunState(): void {
    const state = store.getState();
    store.saveWorkflowState({
      workflows: state.workflows,
      workflowRuns: state.workflowRuns,
      n8nDrafts: state.n8nDrafts,
    });
  }

  async function executeRunAsync(
    run: WorkflowRun,
    graph: WorkflowGraph,
    seedCompletedEvents?: WorkflowNodeEvent[],
  ): Promise<void> {
    const parentsMap = workflowParents(graph.edges);
    const orderedNodes = topologicalOrder(graph);
    const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));

    const nodeResult = new Map<
      string,
      { status: 'succeeded' | 'failed' | 'skipped'; value: unknown; passedBranch?: boolean }
    >();

    if (seedCompletedEvents && seedCompletedEvents.length > 0) {
      for (const ev of seedCompletedEvents) {
        if (ev.status === 'succeeded') {
          const n = nodeById.get(ev.nodeId);
          nodeResult.set(ev.nodeId, {
            status: 'succeeded',
            value: ev.output,
            passedBranch: n?.type === 'condition' ? Boolean(ev.output) : true,
          });
        }
      }
    }

    let failed = false;
    for (const node of orderedNodes) {
      if (failed) break;
      if (nodeResult.has(node.id)) {
        continue;
      }

      const parentIds = parentsMap.get(node.id) ?? [];
      const activeInputs: unknown[] = [];
      let allParentsSkipped = parentIds.length > 0;

      for (const pid of parentIds) {
        const pRes = nodeResult.get(pid);
        if (!pRes || pRes.status === 'failed') {
          failed = true;
          break;
        }
        const pNode = nodeById.get(pid);
        const branchSkipped = pRes.status === 'skipped' || (pNode?.type === 'condition' && pRes.passedBranch === false);
        if (!branchSkipped) {
          allParentsSkipped = false;
          activeInputs.push(pRes.value);
        }
      }
      if (failed) break;

      const startedAt = nowIso();
      if (parentIds.length > 0 && allParentsSkipped) {
        run.events.push({
          nodeId: node.id,
          type: node.type,
          status: 'skipped',
          startedAt,
          finishedAt: nowIso(),
        });
        nodeResult.set(node.id, { status: 'skipped', value: undefined, passedBranch: false });
        continue;
      }

      if (TRIGGER_TYPES.has(node.type)) {
        run.events.push({
          nodeId: node.id,
          type: node.type,
          status: 'running',
          startedAt,
        });
        run.events.push({
          nodeId: node.id,
          type: node.type,
          status: 'succeeded',
          output: run.input,
          startedAt,
          finishedAt: nowIso(),
        });
        nodeResult.set(node.id, { status: 'succeeded', value: run.input, passedBranch: true });
        continue;
      }

      const upstreamValue = activeInputs.length > 0 ? activeInputs[activeInputs.length - 1] : run.input;

      if (node.type === 'field') {
        const fieldName = str(node.config.name, 120);
        if (
          !fieldName ||
          !upstreamValue ||
          typeof upstreamValue !== 'object' ||
          Array.isArray(upstreamValue) ||
          !(fieldName in (upstreamValue as Record<string, unknown>))
        ) {
          const errMsg = `Field "${fieldName || '(unnamed)'}" is missing on upstream object.`;
          run.events.push({
            nodeId: node.id,
            type: node.type,
            status: 'failed',
            error: errMsg,
            startedAt,
            finishedAt: nowIso(),
          });
          nodeResult.set(node.id, { status: 'failed', value: undefined });
          failed = true;
          break;
        }
        const extracted = (upstreamValue as Record<string, unknown>)[fieldName];
        run.events.push({
          nodeId: node.id,
          type: node.type,
          status: 'succeeded',
          output: extracted,
          startedAt,
          finishedAt: nowIso(),
        });
        nodeResult.set(node.id, { status: 'succeeded', value: extracted, passedBranch: true });
        continue;
      }

      if (node.type === 'condition') {
        const fieldName = str(node.config.name || node.config.field, 120);
        const operator = str(node.config.operator, 40) || 'equal';
        const expected = parseExpectedValue(node.config.expected);
        const actual =
          fieldName && upstreamValue && typeof upstreamValue === 'object' && !Array.isArray(upstreamValue)
            ? (upstreamValue as Record<string, unknown>)[fieldName]
            : upstreamValue;

        let matched = false;
        if (operator === 'equal' || operator === 'equals' || operator === '===') {
          matched = actual === expected;
        } else if (operator === 'not_equal') {
          matched = actual !== expected;
        } else if (operator === 'contains') {
          matched = String(actual ?? '').includes(String(expected ?? ''));
        } else if (operator === 'truthy') {
          matched = Boolean(actual);
        } else {
          matched = Boolean(actual);
        }

        run.events.push({
          nodeId: node.id,
          type: node.type,
          status: 'succeeded',
          output: matched,
          startedAt,
          finishedAt: nowIso(),
        });
        nodeResult.set(node.id, { status: 'succeeded', value: matched, passedBranch: matched });
        continue;
      }

      if (node.type === 'merge') {
        run.events.push({
          nodeId: node.id,
          type: node.type,
          status: 'succeeded',
          output: activeInputs,
          startedAt,
          finishedAt: nowIso(),
        });
        nodeResult.set(node.id, { status: 'succeeded', value: activeInputs, passedBranch: true });
        continue;
      }

      if (node.type === 'http') {
        const url = str(node.config.url, 500);
        const method = str(node.config.method, 10).toUpperCase() || 'GET';
        const check = await validateAndResolveExternalUrl(url, {
          allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
        });
        if (!check.ok) {
          run.events.push({
            nodeId: node.id,
            type: node.type,
            status: 'failed',
            error: check.error || 'Blocked outbound HTTP target.',
            startedAt,
            finishedAt: nowIso(),
          });
          failed = true;
          break;
        }
        try {
          const res = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: method === 'POST' ? JSON.stringify(upstreamValue ?? {}) : undefined,
          });
          const text = await res.text();
          if (!res.ok) {
            run.events.push({
              nodeId: node.id,
              type: node.type,
              status: 'failed',
              error: `HTTP ${res.status}`,
              startedAt,
              finishedAt: nowIso(),
            });
            failed = true;
            break;
          }
          run.events.push({
            nodeId: node.id,
            type: node.type,
            status: 'succeeded',
            output: text.slice(0, 2000),
            startedAt,
            finishedAt: nowIso(),
          });
          nodeResult.set(node.id, { status: 'succeeded', value: text, passedBranch: true });
        } catch (err) {
          run.events.push({
            nodeId: node.id,
            type: node.type,
            status: 'failed',
            error: redactSecrets(err instanceof Error ? err.message : 'HTTP step failed'),
            startedAt,
            finishedAt: nowIso(),
          });
          failed = true;
          break;
        }
        continue;
      }

      if (node.type === 'output') {
        run.events.push({
          nodeId: node.id,
          type: node.type,
          status: 'succeeded',
          output: upstreamValue,
          startedAt,
          finishedAt: nowIso(),
        });
        nodeResult.set(node.id, { status: 'succeeded', value: upstreamValue, passedBranch: true });
        continue;
      }

      run.events.push({
        nodeId: node.id,
        type: node.type,
        status: 'succeeded',
        output: upstreamValue,
        startedAt,
        finishedAt: nowIso(),
      });
      nodeResult.set(node.id, { status: 'succeeded', value: upstreamValue, passedBranch: true });
    }

    run.status = failed ? 'failed' : 'succeeded';
    run.finishedAt = nowIso();
    persistRunState();
  }

  // Trigger overdue schedules on boot/router mount
  for (const wf of store.getState().workflows) {
    if (!wf.schedule || wf.publishedVersion == null) continue;
    const nextMs = Date.parse(wf.schedule.nextAt);
    if (!Number.isFinite(nextMs) || nextMs > Date.now()) continue;
    const versionObj = wf.versions.find((v) => v.version === wf.publishedVersion);
    if (!versionObj) continue;

    wf.schedule.nextAt = new Date(Date.now() + wf.schedule.intervalMinutes * 60_000).toISOString();
    const run: WorkflowRun = {
      id: randomUUID(),
      workflowId: wf.id,
      projectId: wf.projectId,
      mode: 'published',
      trigger: 'scheduled',
      version: wf.publishedVersion,
      status: 'running',
      input: wf.schedule.input,
      events: [],
      startedAt: nowIso(),
    };
    store.getState().workflowRuns.unshift(run);
    persistRunState();
    queueMicrotask(() => {
      void executeRunAsync(run, versionObj.graph);
    });
  }

  router.get('/workflows', requirePerm('read', 'workflow'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const workflows = store.getState().workflows.filter((w) => canAccessProjectId(user, w.projectId));
    res.json({ nodes: WORKFLOW_NODE_SPECS, workflows });
  });

  router.post('/workflows/validate', requirePerm('read', 'workflow'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const projectId = str(req.body?.projectId, 80);
    if (projectId && !canAccessProjectId(user, projectId)) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const checked = validateGraphStructure(req.body?.graph);
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }
    res.json({ nodeCount: checked.nodeCount });
  });

  router.put('/workflows', requirePerm('projects:write', 'workflow'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = str(req.body?.id, 100);
    const projectId = str(req.body?.projectId, 100);
    const name = str(req.body?.name, 140);
    const revision = Number(req.body?.revision ?? 0);

    if (!projectId || !canAccessProjectId(user, projectId)) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Workflow name is required.' });
      return;
    }
    const checked = validateGraphStructure(req.body?.graph);
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }

    const state = store.getState();
    const ts = nowIso();
    if (id) {
      const existing = state.workflows.find((w) => w.id === id);
      if (!existing || !canAccessProjectId(user, existing.projectId)) {
        res.status(404).json({ error: 'Workflow not found' });
        return;
      }
      if (existing.revision !== revision) {
        res.status(409).json({ error: `Workflow revision conflict (expected ${existing.revision}, got ${revision}).` });
        return;
      }
      existing.name = name;
      existing.draft = checked.graph;
      existing.revision += 1;
      existing.updatedAt = ts;
      persistRunState();
      res.json({ workflow: existing });
      return;
    }

    if (revision !== 0) {
      res.status(409).json({ error: 'New workflows must start at revision 0.' });
      return;
    }

    const workflow: WorkflowSummary = {
      id: `wf-${randomUUID().slice(0, 8)}`,
      projectId,
      name,
      revision: 1,
      draft: checked.graph,
      versions: [],
      createdAt: ts,
      updatedAt: ts,
    };
    state.workflows.unshift(workflow);
    persistRunState();
    res.json({ workflow });
  });

  router.post('/workflows/:id/publish', requirePerm('projects:write', 'workflow'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const revision = Number(req.body?.revision);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    if (Number.isFinite(revision) && wf.revision !== revision) {
      res.status(409).json({ error: 'Workflow revision mismatch; save or reload before publishing.' });
      return;
    }
    const nextVersion = wf.versions.length + 1;
    wf.versions.push({
      version: nextVersion,
      graph: JSON.parse(JSON.stringify(wf.draft)) as WorkflowGraph,
      publishedAt: nowIso(),
      publishedBy: user.email,
    });
    wf.publishedVersion = nextVersion;
    wf.updatedAt = nowIso();
    persistRunState();
    res.json({ workflow: wf });
  });

  router.post('/workflows/:id/runs', requirePerm('runs:manage', 'workflow_run'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }

    const runId = str(req.body?.runId, 100) || randomUUID();
    const existingRun = store.getState().workflowRuns.find((r) => r.id === runId && r.workflowId === wf.id);
    if (existingRun) {
      res.status(200).json({ run: existingRun });
      return;
    }

    const missionSessionId = str(req.body?.missionSessionId, 100);
    if (missionSessionId) {
      const mission = store.getState().herdrSessions.find((s) => s.id === missionSessionId);
      if (!mission || mission.projectId !== wf.projectId) {
        res.status(404).json({ error: 'Mission session not found for this project.' });
        return;
      }
    }

    const mode = req.body?.mode === 'published' ? 'published' : 'test';
    let graphToRun = wf.draft;
    let version: number | null = null;
    if (mode === 'published') {
      if (wf.publishedVersion == null) {
        res.status(409).json({ error: 'Workflow has no published version yet.' });
        return;
      }
      const ver = wf.versions.find((v) => v.version === wf.publishedVersion);
      if (!ver) {
        res.status(409).json({ error: 'Published workflow version missing.' });
        return;
      }
      graphToRun = ver.graph;
      version = ver.version;
    }

    const run: WorkflowRun = {
      id: runId,
      workflowId: wf.id,
      projectId: wf.projectId,
      mode,
      trigger: 'manual',
      version,
      status: 'running',
      input: parseWorkflowInput(req.body?.input),
      events: [],
      missionSessionId: missionSessionId || undefined,
      startedAt: nowIso(),
    };

    store.getState().workflowRuns.unshift(run);
    persistRunState();
    res.status(202).json({ run });
    queueMicrotask(() => {
      void executeRunAsync(run, graphToRun);
    });
  });

  router.get('/workflows/:id/runs', requirePerm('read', 'workflow_run'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const runs = store.getState().workflowRuns.filter((r) => r.workflowId === wf.id);
    res.json({ runs });
  });

  router.get('/workflows/:id/runs/:runId', requirePerm('read', 'workflow_run'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const runId = paramStr(req.params.runId);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const run = store.getState().workflowRuns.find((r) => r.workflowId === wf.id && r.id === runId);
    if (!run) {
      res.status(404).json({ error: 'Workflow run not found' });
      return;
    }
    res.json({ run });
  });

  router.post('/workflows/:id/runs/:previousId/retry', requirePerm('runs:manage', 'workflow_run'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const previousId = paramStr(req.params.previousId);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const runId = str(req.body?.runId, 100) || randomUUID();
    const existingRun = store.getState().workflowRuns.find((r) => r.id === runId && r.workflowId === wf.id);
    if (existingRun) {
      res.status(200).json({ run: existingRun });
      return;
    }
    const previous = store.getState().workflowRuns.find((r) => r.id === previousId && r.workflowId === wf.id);
    if (!previous) {
      res.status(404).json({ error: 'Previous workflow run not found' });
      return;
    }

    const resume = Boolean(req.body?.resume);
    const ver = previous.version != null ? wf.versions.find((v) => v.version === previous.version) : undefined;
    const graphToRun = ver ? ver.graph : wf.draft;
    const seedEvents = resume ? previous.events.filter((e) => e.status === 'succeeded').map((e) => ({ ...e })) : [];

    const run: WorkflowRun = {
      id: runId,
      workflowId: wf.id,
      projectId: wf.projectId,
      mode: previous.mode,
      trigger: previous.trigger ?? 'manual',
      version: previous.version,
      status: 'running',
      input: previous.input,
      events: [...seedEvents],
      retryOf: previous.id,
      resumedFromCheckpoint: resume || undefined,
      startedAt: nowIso(),
    };
    store.getState().workflowRuns.unshift(run);
    persistRunState();
    res.status(202).json({ run });
    queueMicrotask(() => {
      void executeRunAsync(run, graphToRun, seedEvents);
    });
  });

  router.post('/workflows/:id/runs/:runId/cancel', requirePerm('runs:manage', 'workflow_run'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const runId = paramStr(req.params.runId);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const run = store.getState().workflowRuns.find((r) => r.id === runId && r.workflowId === wf.id);
    if (!run) {
      res.status(404).json({ error: 'Workflow run not found' });
      return;
    }
    if (run.status === 'running') {
      run.status = 'interrupted';
      run.finishedAt = nowIso();
      persistRunState();
    }
    res.json({ run });
  });

  router.post('/workflows/:id/runs/:runId/deliver', requirePerm('runs:manage', 'workflow_run'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const runId = paramStr(req.params.runId);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const run = store.getState().workflowRuns.find((r) => r.id === runId && r.workflowId === wf.id);
    if (!run) {
      res.status(404).json({ error: 'Workflow run not found' });
      return;
    }
    res.json({ run });
  });

  router.post('/workflows/:id/inbound', requirePerm('runs:manage', 'workflow_run'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    if (wf.publishedVersion == null) {
      res.status(409).json({ error: 'Workflow has no published version.' });
      return;
    }
    const ver = wf.versions.find((v) => v.version === wf.publishedVersion);
    if (!ver) {
      res.status(409).json({ error: 'Published workflow version missing.' });
      return;
    }
    const runId = str(req.body?.runId, 100) || randomUUID();
    const existing = store.getState().workflowRuns.find((r) => r.id === runId && r.workflowId === wf.id);
    if (existing) {
      res.status(200).json({ run: existing });
      return;
    }
    const run: WorkflowRun = {
      id: runId,
      workflowId: wf.id,
      projectId: wf.projectId,
      mode: 'published',
      trigger: 'inbound',
      version: ver.version,
      status: 'running',
      input: parseWorkflowInput(req.body?.input),
      events: [],
      startedAt: nowIso(),
    };
    store.getState().workflowRuns.unshift(run);
    persistRunState();
    res.status(202).json({ run });
    queueMicrotask(() => {
      void executeRunAsync(run, ver.graph);
    });
  });

  router.put('/workflows/:id/schedule', requirePerm('projects:write', 'workflow'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    if (wf.publishedVersion == null) {
      res.status(409).json({ error: 'Publish workflow before scheduling.' });
      return;
    }
    const intervalMinutes = Number(req.body?.intervalMinutes);
    if (!Number.isFinite(intervalMinutes) || intervalMinutes < 1) {
      res.status(400).json({ error: 'intervalMinutes must be at least 1.' });
      return;
    }
    wf.schedule = {
      version: wf.publishedVersion,
      intervalMinutes: Math.floor(intervalMinutes),
      input: parseWorkflowInput(req.body?.input),
      nextAt: new Date(Date.now() + Math.floor(intervalMinutes) * 60_000).toISOString(),
      enabled: true,
    };
    wf.updatedAt = nowIso();
    persistRunState();
    res.json({ workflow: wf });
  });

  router.delete('/workflows/:id/schedule', requirePerm('projects:write', 'workflow'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(user, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    delete wf.schedule;
    wf.updatedAt = nowIso();
    persistRunState();
    res.json({ workflow: wf });
  });

  router.post('/workflows/propose', requirePerm('read', 'workflow'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const projectId = str(req.body?.projectId, 100);
    if (projectId && !canAccessProjectId(user, projectId)) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const brief = str(req.body?.brief, 400) || 'Automated check';
    const tId = randomUUID();
    const oId = randomUUID();
    res.json({
      proposal: {
        name: brief.slice(0, 60),
        graph: {
          nodes: [
            { id: tId, type: 'manual', version: 1, position: { x: 40, y: 120 }, config: {} },
            { id: oId, type: 'output', version: 1, position: { x: 320, y: 120 }, config: {} },
          ],
          edges: [{ source: tId, target: oId }],
        },
        testAvailable: false,
      },
    });
  });

  router.get('/workflows/n8n/:projectId', requirePerm('read', 'workflow'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const projectId = paramStr(req.params.projectId);
    if (!canAccessProjectId(user, projectId)) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const drafts = store.getState().n8nDrafts.filter((d) => !d.projectId || d.projectId === projectId);
    res.json({ bindings: [], authoring: true, generation: false, drafts });
  });

  router.post('/workflows/n8n/:projectId/draft', requirePerm('projects:write', 'workflow'), (req: AuthedWorkflowRequest, res) => {
    const user = req.autcirUser!;
    const projectId = paramStr(req.params.projectId);
    if (!canAccessProjectId(user, projectId)) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const draft: N8nDraft = {
      id: `n8n-${randomUUID().slice(0, 8)}`,
      name: str(req.body?.name, 120) || 'Untitled Draft',
      projectId,
      nodes: [],
      connections: {},
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    store.getState().n8nDrafts.unshift(draft);
    persistRunState();
    res.status(201).json({ draft });
  });

  router.get('/workflows/:id/mission-grants', requirePerm('read', 'workflow'), (_req, res) => {
    res.json({ grants: [] });
  });

  router.post('/workflows/:id/mission-grants', requirePerm('runs:manage', 'workflow'), (req, res) => {
    res.json({ grant: { id: randomUUID(), missionId: str(req.body?.missionId, 100), paneId: '' } });
  });

  router.delete('/workflows/:id/mission-grants/:grantId', requirePerm('runs:manage', 'workflow'), (_req, res) => {
    res.json({ ok: true });
  });

  return router;
}
