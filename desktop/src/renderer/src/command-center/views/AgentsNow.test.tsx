// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../apiClient';
import { AgentsNow } from './AgentsNow';

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => { vi.spyOn(api, 'usage').mockResolvedValue({ plans: [], skills: [] }); });
afterEach(() => vi.restoreAllMocks());

const page = async (status: string, writable: boolean): Promise<HTMLElement> => {
  const terminal = { id: 't1', agent: 'claude', name: 'baker', status, where: '~/oven' };
  vi.spyOn(api, 'terminals').mockResolvedValue({ available: true, writable, terminals: [terminal] } as never);
  vi.spyOn(api, 'terminalScreen').mockResolvedValue({ text: 'bread' });
  const at = document.createElement('div');
  const root = createRoot(at);
  await act(async () => { root.render(createElement(AgentsNow, { rows: [], projects: [], onOpenRow: () => undefined })); });
  await act(async () => { at.querySelector<HTMLButtonElement>('.kp-now-list li button')?.click(); });
  return at;
};

const write = async (at: HTMLElement, text: string): Promise<void> => {
  const box = at.querySelector('textarea') as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(box, text);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => { box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
};

it('has nowhere to write unless the server allows it', async () => {
  expect((await page('idle', false)).querySelector('textarea')).toBeNull();
});

it('never writes to one that asks something', async () => {
  const send = vi.spyOn(api, 'writeTerminal').mockResolvedValue(undefined);
  const at = await page('blocked', true);
  expect(at.querySelector('textarea')?.disabled).toBe(true);
  await write(at, 'yes');
  expect(send).not.toHaveBeenCalled();
});

it('empties the box when it was written and keeps the words when it was not', async () => {
  const send = vi.spyOn(api, 'writeTerminal').mockRejectedValueOnce(new Error('It is asking something.'));
  const at = await page('idle', true);
  await write(at, 'go on');
  expect(at.textContent).toContain('It is asking something.');
  expect(at.querySelector('textarea')?.value).toBe('go on');
  send.mockResolvedValue(undefined);
  await write(at, 'go on');
  expect(send).toHaveBeenLastCalledWith('t1', 'go on');
  expect(at.querySelector('textarea')?.value).toBe('');
});

it('starts an agent only in a project that says where it lives', async () => {
  vi.spyOn(api, 'terminals').mockResolvedValue({ available: true, writable: true, terminals: [] });
  const start = vi.spyOn(api, 'startTerminal').mockResolvedValue({ id: 'far/t9' });
  const show = async (homeFolder: string | null): Promise<HTMLElement> => {
    const at = document.createElement('div');
    const project = { id: 'p', name: 'Shop', status: 'active', homeMachine: 'far', homeFolder } as never;
    await act(async () => { createRoot(at).render(createElement(AgentsNow, { rows: [], projects: [project], onOpenRow: () => undefined })); });
    return at;
  };
  expect((await show(null)).querySelector('form')).toBeNull();
  const at = await show('/work/shop');
  expect(at.querySelector('option')?.textContent).toBe('Shop · far');
  await write(at, 'bake');
  await act(async () => { at.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  expect(start).toHaveBeenCalledWith('p', 'bake');
});

it('answers with a line of the question that is on the screen', async () => {
  const answer = vi.spyOn(api, 'answerTerminal').mockRejectedValueOnce(new Error('It asks something else now.')).mockResolvedValue(undefined);
  const lines = (at: HTMLElement): HTMLButtonElement[] => [...at.querySelectorAll<HTMLButtonElement>('.kp-now-answer button')];
  const show = async (writable: boolean): Promise<HTMLElement> => {
    const at = await page('blocked', writable);
    vi.mocked(api.terminalScreen).mockResolvedValue({ text: 'Bake?', question: { options: ['1. Yes', '2. No'], mark: 'm' } });
    await act(async () => { at.querySelector<HTMLButtonElement>('.kp-now-back')?.click(); });
    await act(async () => { at.querySelector<HTMLButtonElement>('.kp-now-list li button')?.click(); });
    return at;
  };
  expect(lines(await show(false))).toHaveLength(0);
  const at = await show(true);
  expect(lines(at).map((line) => line.textContent)).toEqual(['1. Yes', '2. No']);
  await act(async () => { lines(at)[1].click(); });
  expect(answer).toHaveBeenCalledWith('t1', 'm', 1);
  expect(at.textContent).toContain('It asks something else now.');
  await act(async () => { lines(at)[1].click(); });
  expect(answer).toHaveBeenCalledTimes(2);
});

it('shows what is left while no agent is open, and the agents stay when it does not answer', async () => {
  vi.spyOn(api, 'terminals').mockResolvedValue({ available: true, writable: false, terminals: [{ id: 't1', name: 'baker', status: 'idle' }] } as never);
  vi.spyOn(api, 'terminalScreen').mockResolvedValue({ text: 'bread' });
  const show = async (): Promise<HTMLElement> => {
    const at = document.createElement('div');
    await act(async () => { createRoot(at).render(createElement(AgentsNow, { rows: [], projects: [], onOpenRow: () => undefined })); });
    return at;
  };
  vi.spyOn(api, 'usage').mockResolvedValue({
    plans: [{ name: 'Flour', next: true, late: false, windows: [{ hours: 5, left: 60, resets: null }, { hours: 168, left: 12, resets: 1_900_000_000 }] }],
    skills: [{ name: 'knead', times: 7 }],
  });
  const at = await show();
  expect(at.querySelector('.kp-use-plans')?.textContent).toMatch(/Flour.*Use this one.*5 hours.*60%.*7 days.*12%/);
  expect(at.querySelectorAll('.kp-use .is-tight')).toHaveLength(1);
  expect(at.querySelector('.kp-use-skills')?.textContent).toBe('knead7');
  await act(async () => { at.querySelector<HTMLButtonElement>('.kp-now-list li button')?.click(); });
  expect(at.querySelector('.kp-use')).toBeNull();
  vi.spyOn(api, 'usage').mockRejectedValue(new Error('late'));
  const without = await show();
  expect(without.textContent).toContain('baker');
  expect(without.textContent).toContain('Pick an agent');
});
