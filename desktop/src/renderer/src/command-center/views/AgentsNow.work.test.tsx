// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AgentRow } from '../agentStatus';
import { api } from '../apiClient';
import { AgentsNow } from './AgentsNow';

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(api, 'terminals').mockResolvedValue({ available: true, writable: false, terminals: [] } as never);
});
afterEach(() => vi.restoreAllMocks());

const screen = { task_id: 't1', project_id: 'p1', title: 'Cart', agent: 'Baker', status: 'in_progress', result: null };

it('opens the screen of an agent of Kepler from its line', async () => {
  const opened = vi.fn();
  const row = { key: 'c1', state: 'working', name: 'Baker', faceId: 'b', projectId: 'p1', detail: 'Cart', taskId: 't1', at: '' } as AgentRow;
  const at = document.createElement('div');
  const elsewhere = vi.fn();
  await act(async () => { createRoot(at).render(createElement(AgentsNow, { rows: [row], projects: [], onOpenRow: elsewhere, onOpenWork: opened })); });
  await act(async () => { at.querySelector<HTMLButtonElement>('.kp-now-list li button')?.click(); });
  expect(opened).toHaveBeenCalledWith({ taskId: 't1', title: 'Cart' });
  expect(elsewhere).not.toHaveBeenCalled();
});

it('shows what it writes now, and what it wrote when it has ended', async () => {
  const read = vi.spyOn(api, 'taskScreen').mockResolvedValue({ ...screen, live: true, now: 'reading the cart', steps: [] });
  const show = async (): Promise<string> => {
    const at = document.createElement('div');
    await act(async () => { createRoot(at).render(createElement(AgentsNow, { rows: [], projects: [], onOpenRow: () => undefined, work: { taskId: 't1', title: 'Cart' } })); });
    return at.querySelector('.kp-now-screen')?.textContent ?? '';
  };
  expect(await show()).toContain('reading the cart');
  read.mockResolvedValue({ ...screen, agent: 'auto', live: false, now: null, steps: [] });
  const between = await show();
  expect(between).toContain('Waiting');
  expect(between).not.toContain('auto');
  read.mockResolvedValue({ ...screen, status: 'done', live: false, now: null, steps: [{ kind: 'worker', text: 'cart done', at: '2026-01-01T00:00:00Z' }] });
  const ended = await show();
  expect(ended).toContain('cart done');
  expect(ended).not.toContain('Nobody writes');
});
