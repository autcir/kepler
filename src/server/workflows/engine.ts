import { z } from 'zod';
import { workflowParents, type WorkflowGraph, type WorkflowNodeSpec, type WorkflowValue } from '../../shared/workflows';
import { fetchGitHubBranchSha } from '../integrations/github';
import type { CommandCenterStore } from '../store';

import { invokeN8n } from './n8n';

type NodeContext = { store: CommandCenterStore; projectId: string; input: WorkflowValue; test?: boolean; executionKey?: string; config: Record<string, string> };
export const skipBranch = Symbol('skipBranch');
type NodeOutput = WorkflowValue | typeof skipBranch;
type Handler = (context: NodeContext) => NodeOutput | Promise<NodeOutput>;

function node(spec: Omit<WorkflowNodeSpec, 'version' | 'permission' | 'output'>, execute: Handler) {
  return { spec: { ...spec, version: 1, permission: 'read', output: 'json' } satisfies WorkflowNodeSpec, execute };
}

const registry = new Map([
  node({ type: 'manual', label: 'Manual trigger', category: 'Triggers', description: 'Start with the JSON supplied when the workflow runs.', input: null, fields: [] },
    ({ input }) => input),
  node({ type: 'project', label: 'Project snapshot', category: 'Engineering', description: 'Read repository index provenance and task counts for this project.', input: 'json', fields: [] },
    ({ store, projectId }) => {
      const state = store.getState();
      return {
        projectId,
        tasks: state.tasks.filter((task) => task.projectId === projectId).length,
        repositories: state.repositories.filter((repo) => repo.projectId === projectId).length,
        indexes: state.projectIndexes.filter((index) => index.projectId === projectId).slice(0, 20).map((index) => ({
          repository: index.repositoryFullName, commit: index.commitSha, status: index.status,
          indexedAt: index.indexedAt, files: index.filesIndexed,
        })),
      };
    }),
  node({
    type: 'github-branch', label: 'GitHub branch commit', category: 'Engineering',
    description: 'Read the current commit of a GitHub repository connected to this project.',
    input: 'json', fields: [
      { key: 'repository', label: 'Connected repository (owner/name)', required: true },
      { key: 'branch', label: 'Branch (defaults to repository default)', required: false },
    ],
  }, async ({ store, projectId, config }) => {
    const repo = store.getState().repositories.find((item) =>
      item.projectId === projectId && item.provider === 'github' &&
      item.fullName.toLowerCase() === config.repository.toLowerCase());
    if (!repo) throw new Error('GitHub repository is not connected to this project.');
    const branch = config.branch || repo.defaultBranch;
    const commit = await fetchGitHubBranchSha(repo.fullName, branch, store.getIntegrationSecret('github'));
    if (!commit || !/^[0-9a-f]{40,64}$/i.test(commit)) throw new Error('GitHub branch commit unavailable.');
    return { repository: repo.fullName, branch, commit };
  }),
  node({
    type: 'n8n-workflow', label: 'Run an n8n workflow', category: 'Engineering',
    description: 'Send JSON to an n8n webhook authorized for this project. Draft tests use its separate test webhook.',
    input: 'json', fields: [{ key: 'binding', label: 'Project n8n workflow', required: true }],
  }, ({ input, config, projectId, test, executionKey, store }) => {
    if (!executionKey) throw new Error('Execution identity unavailable.');
    return invokeN8n({ projectId, key: config.binding, data: input, test: !!test, executionKey, drafts: store.getState().n8nDrafts });
  }),
  node({ type: 'field', label: 'Select JSON field', category: 'Data', description: 'Extract a top-level property from an incoming JSON object.', input: 'json', fields: [{ key: 'name', label: 'Property name', required: true }] },
    ({ input, config }) => {
      if (!input || typeof input !== 'object' || Array.isArray(input) || !Object.hasOwn(input, config.name)) {
        throw new Error('The incoming JSON object does not contain the configured property.');
      }
      return input[config.name];
    }),
  node({
    type: 'condition', label: 'Compare JSON field', category: 'Control flow',
    description: 'Continue this branch when an incoming property satisfies the comparison.',
    input: 'json',
    fields: [
      { key: 'name', label: 'Property name', required: true },
      { key: 'expected', label: 'Expected JSON scalar', required: true },
      { key: 'operator', label: 'Comparison', required: true, options: [
        { value: 'equal', label: 'Equals' }, { value: 'different', label: 'Does not equal' },
      ] },
    ],
  }, ({ input, config }) => {
    const expected = readScalar(config.expected);
    const matches = !!input && typeof input === 'object' && !Array.isArray(input) &&
      Object.hasOwn(input, config.name) && input[config.name] === expected;
    return matches === (config.operator === 'equal') ? input : skipBranch;
  }),
  node({ type: 'merge', label: 'Collect branch results', category: 'Control flow',
    description: 'Collect completed branch results into a JSON array in connection order. Skipped branches are omitted.',
    input: 'json-list', fields: [] },
    ({ input }) => input),
  node({ type: 'output', label: 'Output', category: 'Data', description: 'Record incoming JSON as a workflow result.', input: 'json', fields: [] },
    ({ input }) => input),
].map((entry) => [entry.spec.type, entry]));

export const workflowNodeSpecs = [...registry.values()].map(({ spec }) => spec);

const id = z.uuid();
export const graphSchema = z.strictObject({
  nodes: z.array(z.strictObject({
    id, type: z.string().max(40), version: z.literal(1),
    position: z.strictObject({ x: z.number().min(-100000).max(100000), y: z.number().min(-100000).max(100000) }),
    config: z.record(z.string().max(40), z.string().max(200)),
  })).max(24),
  edges: z.array(z.strictObject({ source: id, target: id })).max(24),
});

const scalarSchema = z.union([z.null(), z.string(), z.number(), z.boolean()]);

function readScalar(value: string) {
  try {
    return scalarSchema.parse(JSON.parse(value));
  } catch {
    throw new Error('Compare JSON field expects a JSON string, number, boolean, or null.');
  }
}

export function orderGraph(graph: WorkflowGraph, complete: boolean): WorkflowGraph['nodes'] {
  const nodes = new Map(graph.nodes.map((item) => [item.id, item]));
  if (nodes.size !== graph.nodes.length) throw new Error('Node identifiers must be unique.');
  let triggers = 0;
  for (const item of graph.nodes) {
    const spec = registry.get(item.type)?.spec;
    if (!spec || spec.version !== item.version) throw new Error('Unknown node type or version.');
    if (spec.input === null) triggers += 1;
    if (Object.keys(item.config).some((key) => !spec.fields.some((field) => field.key === key))) {
      throw new Error('Unknown node configuration field.');
    }
    if (complete && spec.fields.some((field) => field.required && !item.config[field.key]?.trim())) {
      throw new Error(`${spec.label} requires configuration.`);
    }
    if (spec.fields.some((field) => item.config[field.key] && field.options &&
        !field.options.some((option) => option.value === item.config[field.key]))) {
      throw new Error(`${spec.label} contains an invalid option.`);
    }
    if (complete && item.type === 'condition') readScalar(item.config.expected);
  }

  const parents = workflowParents(graph.edges);
  for (const [target, sources] of parents) {
    const spec = registry.get(nodes.get(target)?.type ?? '')?.spec;
    const capacity = spec?.input === 'json-list' ? 8 : spec?.input === 'json' ? 1 : 0;
    if (sources.length > capacity || new Set(sources).size !== sources.length ||
        sources.some((source) => !nodes.has(source) || nodes.get(source)?.type === 'output')) {
      throw new Error('Connect distinct JSON outputs to available node inputs.');
    }
  }

  const ordered: WorkflowGraph['nodes'] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();
  function visit(item: WorkflowGraph['nodes'][number]) {
    if (visiting.has(item.id)) throw new Error('Workflow connections cannot form a cycle.');
    if (visited.has(item.id)) return;
    visiting.add(item.id);
    const sources = parents.get(item.id);
    if (sources) sources.forEach((source) => visit(nodes.get(source)!));
    else if (complete && item.type !== 'manual') throw new Error('Connect every node to the manual trigger.');
    visiting.delete(item.id);
    visited.add(item.id);
    ordered.push(item);
  }
  graph.nodes.forEach(visit);
  if (complete && triggers !== 1) throw new Error('Add exactly one manual trigger.');
  return ordered;
}

export function executeNode(item: WorkflowGraph['nodes'][number], context: Omit<NodeContext, 'config'>) {
  return registry.get(item.type)!.execute({ ...context, config: item.config });
}
