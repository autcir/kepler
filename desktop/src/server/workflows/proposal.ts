import { randomUUID } from 'node:crypto';
import type { N8nDraft, WorkflowGraph } from '../../shared/workflows';
import { projectN8nBindings } from './n8n';

export function proposeN8nWorkflow(projectId: string, brief: string, drafts?: N8nDraft[]) {
  const tokens = new Set(brief.toLowerCase().match(/[a-z0-9_-]+/g) ?? []);
  const available = projectN8nBindings(projectId, drafts);
  const matches = available.filter(({ key }) => tokens.has(key.toLowerCase()));
  if (matches.length !== 1) {
    throw new Error(available.length
      ? 'Name exactly one n8n workflow approved for this project.'
      : 'This project has no approved n8n workflow yet.');
  }

  const binding = matches[0];
  const schedule = brief.match(/\b(?:ogni|every)\s+(\d{1,5})\s*(minut[io]|minutes?|or[ae]|hours?)\b/i);
  const multiplier = schedule && /^(?:or|hour)/i.test(schedule[2]) ? 60 : 1;
  const intervalMinutes = schedule ? Number(schedule[1]) * multiplier : undefined;
  if (intervalMinutes !== undefined && (intervalMinutes < 1 || intervalMinutes > 10080)) {
    throw new Error('Choose a schedule from 1 minute to 7 days.');
  }

  const nodes: WorkflowGraph['nodes'] = [
    { id: randomUUID(), type: 'manual', version: 1, position: { x: 30, y: 80 }, config: {} },
    { id: randomUUID(), type: 'n8n-workflow', version: 1, position: { x: 270, y: 80 }, config: { binding: binding.key } },
    { id: randomUUID(), type: 'output', version: 1, position: { x: 510, y: 80 }, config: {} },
  ];
  const graph: WorkflowGraph = {
    nodes,
    edges: [{ source: nodes[0].id, target: nodes[1].id }, { source: nodes[1].id, target: nodes[2].id }],
  };
  return { name: `n8n · ${binding.key}`, graph, intervalMinutes, testAvailable: binding.testAvailable };
}
