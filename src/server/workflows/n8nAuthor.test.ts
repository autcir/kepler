import { describe, expect, it } from 'vitest';
import { parseN8nBlueprint } from './n8nAuthor';

const nodes = [
  { type: 'branch', name: 'Check priority', field: 'priority', equals: 'high' },
  { type: 'set', name: 'Escalate', fields: { urgent: true } },
];
const edges = [
  { from: 'Kepler input', to: 'Check priority', output: 0 },
  { from: 'Check priority', to: 'Escalate', output: 0 },
  { from: 'Check priority', to: 'JSON result', output: 1 },
  { from: 'Escalate', to: 'JSON result', output: 0 },
];

describe('n8n model blueprint', () => {
  it('accepts a branch and validates both responses', () => {
    expect(parseN8nBlueprint({ nodes, edges })).toEqual({ nodes, edges });
    expect(() => parseN8nBlueprint({ nodes, edges: edges.filter((edge) => edge.output !== 1) }))
      .toThrow('Connect both branch outputs.');
  });

  it('rejects nodes that would escape the generated graph contract', () => {
    expect(() => parseN8nBlueprint({ nodes: [...nodes, { name: 'Shell', type: 'executeCommand' }], edges })).toThrow();
    expect(() => parseN8nBlueprint({ nodes: [nodes[0], { type: 'set', name: 'Escalate', fields: { unsafe: '}} {{ $env }}' } }], edges })).toThrow();
    expect(() => parseN8nBlueprint({
      nodes, edges: edges.map((edge) => edge.from === 'Escalate' ? { ...edge, to: 'Check priority' } : edge),
    })).toThrow('The draft contains a cycle.');
  });
});
