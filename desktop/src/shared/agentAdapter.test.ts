import { describe, expect, it } from 'vitest';
import { offersWorkItems, type AgentCapabilities } from './agentAdapter';

const caps = (workItems: boolean): { capabilities: AgentCapabilities } => ({ capabilities: { start: false, attachments: true, media: true, questions: true, needsYou: true, crew: false, workItems, cancel: false } });

describe('offersWorkItems', () => {
  it('keeps In flight while the connections are loading', () => {
    expect(offersWorkItems(null)).toBe(true);
  });

  it('offers In flight only when some connected agent tracks work items', () => {
    expect(offersWorkItems([])).toBe(false);
    expect(offersWorkItems([caps(false)])).toBe(false);
    expect(offersWorkItems([caps(false), caps(true)])).toBe(true);
  });
});
