import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AgentConnection } from '../../shared/agentAdapter';

// First run's step 4 offers Capy alone: Claude Code, Codex, Cursor and custom agents are gone from yoji.

const state = vi.hoisted(() => ({ agents: [] as unknown[] }));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useAgentConnections: () => state.agents,
  useIntegrationsSource: () => null,
}));
vi.mock('./platform', () => ({ bridge: {} }));

const { FirstAgent } = await import('./FirstRun');

const capy: AgentConnection = { id: 'c1', kind: 'capy', label: 'Capy', status: 'active', capabilities: { start: true, attachments: false, media: false, questions: true, needsYou: true, crew: false, workItems: false, cancel: false } };
const step = (): string => renderToStaticMarkup(createElement(FirstAgent, { onNext: () => undefined }));
const rows = (html: string): string[] => [...html.matchAll(/<div class="st-rt"><b>([^<]+)<\/b>/g)].map((m) => m[1]!);

describe('first run: first agent', () => {
  it('offers only Capy, with Skip for now until it is connected', () => {
    state.agents = [];
    const html = step();
    expect(rows(html)).toEqual(['Capy']);
    expect(html).toContain('Connect');
    expect(html).toContain('Skip for now');
    expect(html).not.toMatch(/Claude Code|Codex|Cursor|Custom agent|this Mac/);
  });

  it('shows Capy connected and Continue once it is', () => {
    state.agents = [capy];
    const html = step();
    expect(rows(html)).toEqual(['Capy']);
    expect(html).toContain('Connected');
    expect(html).toContain('Continue');
    expect(html).not.toContain('Skip for now');
  });
});
