import { randomUUID } from 'node:crypto';
import express, { type Router } from 'express';
import {
  type WorkflowGraph,
  type WorkflowNodeSpec,
  workflowParents,
} from '../../shared/workflows';
import { nowIso, paramStr, type AuthedRequest, type RouterHelpers, str } from '../routerHelpers';
import type {
  CommandCenterStore,
  StoredWorkflowRecord,
  StoredWorkflowRunRecord,
} from '../store';

const WORKFLOW_NODES: WorkflowNodeSpec[] = [
  {
    type: 'manual',
    label: 'Manual Trigger',
    category: 'trigger',
    version: 1,
    input: false,
    description: 'Starts the workflow with JSON payload input.',
  },
  {
    type: 'field',
    label: 'Pick Field',
    category: 'transform',
    version: 1,
    input: true,
    description: 'Extracts a named property from incoming JSON.',
    fields: [{ name: 'name', label: 'Field Name', type: 'text', required: true, placeholder: 'result' }],
  },
  {
    type: 'condition',
    label: 'Condition Branch',
    category: 'logic',
    version: 1,
    input: true,
    description: 'Continues only when field comparison matches expected value.',
    fields: [
      { name: 'name', label: 'Field Name', type: 'text', required: true },
      { name: 'operator', label: 'Operator', type: 'select', options: ['equal', 'not_equal'], required: true },
      { name: 'expected', label: 'Expected Value', type: 'text', required: true },
    ],
  },
  {
    type: 'merge',
    label: 'Merge Branches',
    category: 'logic',
    version: 1,
    input: true,
    description: 'Joins outputs from multiple upstream branches.',
  },
  {
    type: 'output',
    label: 'Workflow Output',
    category: 'output',
    version: 1,
    input: true,
    description: 'Records the final result of the workflow execution.',
  },
];

function validateWorkflowGraph(graph: WorkflowGraph): { ok: true } | { ok: false; error: string } {
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges) || graph.nodes.length === 0) {
    return { ok: false, error: 'Workflow graph must contain at least one node.' };
  }
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  if (nodeMap.size !== graph.nodes.length) {
    return { ok: false, error: 'Duplicate workflow node IDs.' };
  }

  for (const edge of graph.edges) {
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) {
      return { ok: false, error: 'Edge references unknown node.' };
    }
    if (edge.source === edge.target) {
      return { ok: false, error: 'Self-loop cycles are not permitted in workflow DAGs.' };
    }
  }

  // Cycle detection via Kahn's algorithm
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
  let visited = 0;
  while (queue.length > 0) {
    const id = queue.shift()!;
    visited += 1;
    for (const next of adj.get(id) ?? []) {
      const d = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, d);
      if (d === 0) queue.push(next);
    }
  }
  if (visited !== graph.nodes.length) {
    return { ok: false, error: 'Cycle detected in workflow graph.' };
  }

  // Connectivity check: every non-trigger node must be reachable from a root/trigger node
  const parents = workflowParents(graph.edges);
  for (const n of graph.nodes) {
    if (n.type !== 'manual' && (parents.get(n.id)?.length ?? 0) === 0) {
      return { ok: false, error: `Disconnected node "${n.id}" (${n.type}) has no incoming edge.` };
    }
  }

  return { ok: true };
}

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

function topoSort(graph: WorkflowGraph): string[] {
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
  const q = graph.nodes.filter((n) => (inDegree.get(n.id) ?? 0) === 0).map((n) => n.id);
  const order: string[] = [];
  while (q.length > 0) {
    const id = q.shift()!;
    order.push(id);
    for (const next of adj.get(id) ?? []) {
      const rem = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, rem);
      if (rem === 0) q.push(next);
    }
  }
  return order;
}

export function createWorkflowRouter(store: CommandCenterStore, helpers: RouterHelpers): Router {
  const router = express.Router();
  const { requirePerm, canAccessProjectId, denyProjectAccess } = helpers;

  function executeWorkflowAsync(
    workflow: StoredWorkflowRecord,
    graph: WorkflowGraph,
    run: StoredWorkflowRunRecord,
    resumeCompletedIds?: Set<string>,
  ): void {
    setTimeout(() => {
      const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
      const parentsMap = workflowParents(graph.edges);
      const nodeResults = new Map<string, { status: 'succeeded' | 'failed' | 'skipped'; output?: unknown }>();

      for (const ev of run.events) {
        if (ev.status === 'succeeded' || ev.status === 'skipped') {
          nodeResults.set(ev.nodeId, { status: ev.status, output: ev.output });
        }
      }

      const order = topoSort(graph);
      let failed = false;
      let finalOutput: unknown = run.input;

      for (const nodeId of order) {
        if (run.status === 'cancelled') return;
        const node = nodeMap.get(nodeId);
        if (!node) continue;

        if (resumeCompletedIds?.has(nodeId) && nodeResults.has(nodeId)) {
          const prev = nodeResults.get(nodeId)!;
          finalOutput = prev.output;
          continue;
        }

        const parentIds = parentsMap.get(nodeId) ?? [];
        const parentOutputs = parentIds
          .map((pid) => nodeResults.get(pid))
          .filter((r): r is { status: 'succeeded' | 'failed' | 'skipped'; output?: unknown } => Boolean(r));

        // Skip if all parents skipped (unless merge has at least one succeeded parent)
        if (parentIds.length > 0) {
          const activeParentOutputs = parentOutputs.filter((p) => p.status === 'succeeded');
          if (activeParentOutputs.length === 0) {
            nodeResults.set(nodeId, { status: 'skipped' });
            run.events.push({
              nodeId,
              nodeType: node.type,
              status: 'skipped',
              timestamp: nowIso(),
            });
            continue;
          }
        }

        run.events.push({
          nodeId,
          nodeType: node.type,
          status: 'running',
          timestamp: nowIso(),
        });

        try {
          let out: unknown;
          const activeParentValues = parentOutputs
            .filter((p) => p.status === 'succeeded')
            .map((p) => p.output);

          if (node.type === 'manual') {
            out = run.input;
          } else if (node.type === 'field') {
            const key = node.config?.name || '';
            const src = activeParentValues[0];
            if (!src || typeof src !== 'object' || !(key in (src as Record<string, unknown>))) {
              throw new Error(`Field "${key}" missing from input payload`);
            }
            out = (src as Record<string, unknown>)[key];
          } else if (node.type === 'condition') {
            const key = node.config?.name || '';
            const expectedRaw = node.config?.expected ?? '';
            const op = node.config?.operator || 'equal';
            const src = activeParentValues[0];
            const actual = src && typeof src === 'object' ? (src as Record<string, unknown>)[key] : src;
            const matches = String(actual) === String(expectedRaw);
            const pass = op === 'not_equal' ? !matches : matches;
            if (!pass) {
              nodeResults.set(nodeId, { status: 'skipped' });
              run.events.push({
                nodeId,
                nodeType: node.type,
                status: 'skipped',
                timestamp: nowIso(),
              });
              continue;
            }
            out = src;
          } else if (node.type === 'merge') {
            out = activeParentValues;
          } else if (node.type === 'output') {
            out = activeParentValues.length === 1 ? activeParentValues[0] : activeParentValues;
            finalOutput = out;
          } else {
            out = activeParentValues[0];
          }

          nodeResults.set(nodeId, { status: 'succeeded', output: out });
          run.events.push({
            nodeId,
            nodeType: node.type,
            status: 'succeeded',
            output: out,
            timestamp: nowIso(),
          });
        } catch (err) {
          failed = true;
          const msg = err instanceof Error ? err.message : 'Node execution failed';
          nodeResults.set(nodeId, { status: 'failed' });
          run.events.push({
            nodeId,
            nodeType: node.type,
            status: 'failed',
            error: msg,
            timestamp: nowIso(),
          });
          run.error = msg;
          break;
        }
      }

      run.status = failed ? 'failed' : 'succeeded';
      run.output = failed ? undefined : finalOutput;
      run.finishedAt = nowIso();
      store.saveWorkflowState({ workflows: store.getState().workflows, workflowRuns: store.getState().workflowRuns });
    }, 5);
  }

  // Sweep due workflow schedules on startup & periodic interval
  function runDueSchedules(): void {
    const state = store.getState();
    const now = Date.now();
    for (const wf of state.workflows) {
      if (!wf.schedule || !wf.schedule.nextAt) continue;
      if (Date.parse(wf.schedule.nextAt) > now) continue;
      const versionObj = wf.versions.find((v) => v.version === wf.schedule!.version) ?? wf.versions.at(-1);
      if (!versionObj) continue;
      wf.schedule.nextAt = new Date(now + wf.schedule.intervalMinutes * 60_000).toISOString();
      wf.schedule.nextRunAt = wf.schedule.nextAt;
      const run: StoredWorkflowRunRecord = {
        id: randomUUID(),
        workflowId: wf.id,
        projectId: wf.projectId,
        revision: wf.revision,
        version: versionObj.version,
        mode: 'published',
        trigger: 'scheduled',
        status: 'running',
        input: parseWorkflowInput(wf.schedule.input),
        events: [],
        startedAt: nowIso(),
      };
      state.workflowRuns.unshift(run);
      store.saveWorkflowState({ workflows: state.workflows, workflowRuns: state.workflowRuns });
      executeWorkflowAsync(wf, versionObj.graph, run);
    }
  }

  setTimeout(() => runDueSchedules(), 25);

  router.get('/workflows', requirePerm('read', 'project'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const workflows = store.getState().workflows.filter((w) => canAccessProjectId(user, w.projectId));
    res.json({ nodes: WORKFLOW_NODES, workflows });
  });

  router.post('/workflows/validate', requirePerm('read', 'project'), (req: AuthedRequest, res) => {
    const graph = req.body?.graph as WorkflowGraph;
    const checked = validateWorkflowGraph(graph);
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }
    res.json({ nodeCount: graph.nodes.length });
  });

  router.post('/workflows/propose', requirePerm('tasks:write', 'project'), (req, res) => {
    const brief = str(req.body?.brief, 500) || 'Automated engineering check';
    const n1 = randomUUID();
    const n2 = randomUUID();
    res.json({
      proposal: {
        name: brief.slice(0, 60),
        graph: {
          nodes: [
            { id: n1, type: 'manual', version: 1, position: { x: 40, y: 80 }, config: {} },
            { id: n2, type: 'output', version: 1, position: { x: 320, y: 80 }, config: {} },
          ],
          edges: [{ source: n1, target: n2 }],
        },
        testAvailable: true,
      },
    });
  });

  router.put('/workflows', requirePerm('tasks:write', 'project'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const state = store.getState();
    const id = str(req.body?.id, 80);
    const projectId = str(req.body?.projectId, 80);
    const name = str(req.body?.name, 140) || 'Untitled Workflow';
    const revision = Number(req.body?.revision ?? 0);
    const graph = req.body?.graph as WorkflowGraph;

    if (!canAccessProjectId(user, projectId)) {
      denyProjectAccess(user, res, 'project', id || projectId, projectId);
      return;
    }
    const valid = validateWorkflowGraph(graph);
    if (!valid.ok) {
      res.status(400).json({ error: valid.error });
      return;
    }

    const ts = nowIso();
    if (id) {
      const existing = state.workflows.find((w) => w.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Workflow not found' });
        return;
      }
      if (existing.revision !== revision) {
        res.status(409).json({ error: `Stale workflow revision ${revision}; current revision is ${existing.revision}` });
        return;
      }
      existing.name = name;
      existing.graph = graph;
      existing.revision += 1;
      existing.updatedAt = ts;
      store.saveWorkflowState({ workflows: state.workflows });
      res.json({ workflow: existing });
      return;
    }

    const workflow: StoredWorkflowRecord = {
      id: `wf-${randomUUID().slice(0, 10)}`,
      projectId,
      name,
      revision: 1,
      versions: [],
      graph,
      createdAt: ts,
      updatedAt: ts,
    };
    state.workflows.unshift(workflow);
    store.saveWorkflowState({ workflows: state.workflows });
    res.json({ workflow });
  });

  router.post('/workflows/:id/publish', requirePerm('tasks:write', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const rev = Number(req.body?.revision ?? wf.revision);
    if (rev !== wf.revision) {
      res.status(409).json({ error: 'Stale workflow revision' });
      return;
    }
    const nextVersion = wf.versions.length + 1;
    wf.versions.push({
      version: nextVersion,
      revision: wf.revision,
      graph: JSON.parse(JSON.stringify(wf.graph)) as WorkflowGraph,
      publishedAt: nowIso(),
    });
    wf.publishedRevision = wf.revision;
    wf.updatedAt = nowIso();
    store.saveWorkflowState({ workflows: store.getState().workflows });
    res.json({ workflow: wf });
  });

  router.get('/workflows/:id/runs', requirePerm('read', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(req.autcirUser!, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const runs = store.getState().workflowRuns.filter((r) => r.workflowId === id);
    res.json({ runs });
  });

  router.get('/workflows/:id/runs/:runId', requirePerm('read', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const runId = paramStr(req.params.runId);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(req.autcirUser!, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const run = store.getState().workflowRuns.find((r) => r.workflowId === id && r.id === runId);
    if (!run) {
      res.status(404).json({ error: 'Workflow run not found' });
      return;
    }
    res.json({ run });
  });

  function handleStartRun(
    req: AuthedRequest,
    res: express.Response,
    trigger: 'manual' | 'inbound',
  ): void {
    const id = paramStr(req.params.id);
    const state = store.getState();
    const wf = state.workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(req.autcirUser!, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const runId = str(req.body?.runId, 80) || randomUUID();
    const existing = state.workflowRuns.find((r) => r.id === runId && r.workflowId === id);
    if (existing) {
      res.status(200).json({ run: existing });
      return;
    }

    const missionSessionId = str(req.body?.missionSessionId, 80) || undefined;
    if (missionSessionId) {
      const mission = state.herdrSessions.find((s) => s.id === missionSessionId);
      if (!mission || mission.projectId !== wf.projectId) {
        res.status(404).json({ error: 'Mission session does not belong to workflow project' });
        return;
      }
    }

    const mode: 'test' | 'published' = trigger === 'inbound' ? 'published' : (req.body?.mode === 'test' ? 'test' : 'published');
    const publishedVersion = wf.versions.at(-1) ?? null;
    if (mode === 'published' && !publishedVersion) {
      res.status(400).json({ error: 'Publish a workflow version before running published mode.' });
      return;
    }

    const graphToRun = mode === 'published' && publishedVersion ? publishedVersion.graph : wf.graph;
    const parsedInput = parseWorkflowInput(req.body?.input);

    const run: StoredWorkflowRunRecord = {
      id: runId,
      workflowId: wf.id,
      projectId: wf.projectId,
      revision: Number(req.body?.revision ?? wf.revision),
      version: mode === 'published' && publishedVersion ? publishedVersion.version : null,
      mode,
      trigger,
      status: 'running',
      input: parsedInput,
      missionSessionId,
      events: [],
      startedAt: nowIso(),
    };
    state.workflowRuns.unshift(run);
    store.saveWorkflowState({ workflowRuns: state.workflowRuns });
    executeWorkflowAsync(wf, graphToRun, run);
    res.status(202).json({ run });
  }

  router.post('/workflows/:id/runs', requirePerm('runs:manage', 'project'), (req: AuthedRequest, res) => {
    handleStartRun(req, res, 'manual');
  });

  router.post('/workflows/:id/inbound', requirePerm('runs:manage', 'project'), (req: AuthedRequest, res) => {
    handleStartRun(req, res, 'inbound');
  });

  router.post('/workflows/:id/runs/:runId/retry', requirePerm('runs:manage', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const previousId = paramStr(req.params.runId);
    const state = store.getState();
    const wf = state.workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(req.autcirUser!, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const newRunId = str(req.body?.runId, 80) || randomUUID();
    const existing = state.workflowRuns.find((r) => r.id === newRunId && r.workflowId === id);
    if (existing) {
      res.status(200).json({ run: existing });
      return;
    }
    const prev = state.workflowRuns.find((r) => r.id === previousId && r.workflowId === id);
    if (!prev) {
      res.status(404).json({ error: 'Previous run not found' });
      return;
    }

    const resume = Boolean(req.body?.resume);
    const versionObj = prev.version ? wf.versions.find((v) => v.version === prev.version) : null;
    const graphToRun = versionObj ? versionObj.graph : wf.graph;
    const completedSet = resume
      ? new Set(prev.events.filter((e) => e.status === 'succeeded' || e.status === 'skipped').map((e) => e.nodeId))
      : undefined;

    const run: StoredWorkflowRunRecord = {
      id: newRunId,
      workflowId: wf.id,
      projectId: wf.projectId,
      revision: prev.revision,
      version: prev.version,
      mode: prev.mode,
      trigger: prev.trigger,
      status: 'running',
      input: prev.input,
      retryOf: prev.id,
      resumedFromCheckpoint: resume,
      events: resume ? prev.events.filter((e) => e.status === 'succeeded' || e.status === 'skipped').map((e) => ({ ...e })) : [],
      startedAt: nowIso(),
    };
    state.workflowRuns.unshift(run);
    store.saveWorkflowState({ workflowRuns: state.workflowRuns });
    executeWorkflowAsync(wf, graphToRun, run, completedSet);
    res.status(202).json({ run });
  });

  router.post('/workflows/:id/runs/:runId/cancel', requirePerm('runs:manage', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const runId = paramStr(req.params.runId);
    const run = store.getState().workflowRuns.find((r) => r.workflowId === id && r.id === runId);
    if (!run) {
      res.status(404).json({ error: 'Workflow run not found' });
      return;
    }
    run.status = 'cancelled';
    run.finishedAt = nowIso();
    store.saveWorkflowState({ workflowRuns: store.getState().workflowRuns });
    res.json({ run });
  });

  router.post('/workflows/:id/runs/:runId/deliver', requirePerm('runs:manage', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const runId = paramStr(req.params.runId);
    const run = store.getState().workflowRuns.find((r) => r.workflowId === id && r.id === runId);
    if (!run) {
      res.status(404).json({ error: 'Workflow run not found' });
      return;
    }
    run.deliveredAt = nowIso();
    store.saveWorkflowState({ workflowRuns: store.getState().workflowRuns });
    res.json({ run });
  });

  router.put('/workflows/:id/schedule', requirePerm('tasks:write', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(req.autcirUser!, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const intervalMinutes = Number(req.body?.intervalMinutes);
    if (!Number.isFinite(intervalMinutes) || intervalMinutes < 1) {
      res.status(400).json({ error: 'intervalMinutes must be at least 1' });
      return;
    }
    const versionObj = wf.versions.at(-1);
    if (!versionObj) {
      res.status(400).json({ error: 'Publish a workflow version before scheduling.' });
      return;
    }
    const nextAt = new Date(Date.now() + intervalMinutes * 60_000).toISOString();
    wf.schedule = {
      version: versionObj.version,
      revision: Number(req.body?.revision ?? wf.revision),
      intervalMinutes,
      input: parseWorkflowInput(req.body?.input),
      nextAt,
      nextRunAt: nextAt,
    };
    wf.updatedAt = nowIso();
    store.saveWorkflowState({ workflows: store.getState().workflows });
    res.json({ workflow: wf });
  });

  router.delete('/workflows/:id/schedule', requirePerm('tasks:write', 'project'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const wf = store.getState().workflows.find((w) => w.id === id);
    if (!wf || !canAccessProjectId(req.autcirUser!, wf.projectId)) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    wf.schedule = null;
    wf.updatedAt = nowIso();
    store.saveWorkflowState({ workflows: store.getState().workflows });
    res.json({ workflow: wf });
  });

  router.get('/workflows/:id/mission-grants', requirePerm('read', 'project'), (req, res) => {
    const wf = store.getState().workflows.find((w) => w.id === paramStr(req.params.id));
    if (!wf) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    res.json({ grants: wf.missionGrants ?? [] });
  });

  router.post('/workflows/:id/mission-grants', requirePerm('tasks:write', 'project'), (req, res) => {
    const wf = store.getState().workflows.find((w) => w.id === paramStr(req.params.id));
    if (!wf) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const missionId = str(req.body?.missionId, 80);
    const mission = store.getState().herdrSessions.find((s) => s.id === missionId);
    const grant = {
      id: `gr-${randomUUID().slice(0, 8)}`,
      missionId,
      paneId: mission?.paneId ?? '',
      createdAt: nowIso(),
    };
    wf.missionGrants = [...(wf.missionGrants ?? []), grant];
    store.saveWorkflowState({ workflows: store.getState().workflows });
    res.status(201).json({ grant });
  });

  router.delete('/workflows/:id/mission-grants/:grantId', requirePerm('tasks:write', 'project'), (req, res) => {
    const wf = store.getState().workflows.find((w) => w.id === paramStr(req.params.id));
    if (!wf) {
      res.status(404).json({ error: 'Workflow not found' });
      return;
    }
    const gid = paramStr(req.params.grantId);
    wf.missionGrants = (wf.missionGrants ?? []).filter((g) => g.id !== gid);
    store.saveWorkflowState({ workflows: store.getState().workflows });
    res.json({ ok: true });
  });

  router.get('/workflows/n8n/:projectId', requirePerm('read', 'project'), (req, res) => {
    const projectId = paramStr(req.params.projectId);
    const drafts = store.getState().workflows.flatMap((w) => w.n8nDrafts ?? []).filter((d) => d.projectId === projectId);
    res.json({
      bindings: [{ key: 'manual', label: 'Manual Trigger', testAvailable: true }],
      authoring: true,
      generation: true,
      drafts,
    });
  });

  return router;
}
