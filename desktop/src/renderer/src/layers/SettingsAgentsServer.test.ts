// @vitest-environment jsdom
// Settings › Agents › Capy: the Capy server under Advanced is closed and empty, and a key saved with it closed reaches
// the backend as it always did (just the key). Opened and filled, the key goes with the server; a half-filled or
// non-https server is caught before anything is sent, and a refusal from that server shows beside it.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AgentConnection } from '../../../shared/agentAdapter';
import type { CapyServer } from '../../../shared/capyServer';

const state = vi.hoisted(() => ({ connections: [] as AgentConnection[], connect: vi.fn(async (_key: string, _server?: CapyServer) => null as unknown) }));
vi.mock('../integrationsData', async (original) => ({
  ...(await original<typeof import('../integrationsData')>()),
  useAgentConnections: () => state.connections,
  useIntegrationsSource: () => ({ connectCapy: state.connect, disconnectCapy: async () => null }),
  useIntegrations: () => ({ connections: [], providers: [], calendars: [] }),
  useModelDefaults: () => null,
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const { SettingsAgents } = await import('./SettingsAgents');
const CAPY = { id: 'c1', kind: 'capy', label: 'Capy', status: 'active', capabilities: { start: false, attachments: true, media: true, questions: true, needsYou: true, crew: true, workItems: true, cancel: false } } satisfies AgentConnection;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  state.connect.mockReset();
  state.connections = [];
});

function mount(): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  act(() => root!.render(createElement(SettingsAgents)));
  return host;
}

const input = (host: HTMLElement, sel: string) => host.querySelector<HTMLInputElement>(sel)!;
function type(el: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const button = (host: HTMLElement, text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === text)!;
const click = async (el: HTMLElement) => act(async () => void el.click());

describe('the Capy server in Settings › Agents', () => {
  it('is closed and empty, and a key saved without it goes alone', async () => {
    const host = mount();
    expect(host.querySelector('.si-server')).toBeNull();
    expect(button(host, 'Advanced').getAttribute('aria-expanded')).toBe('false');
    type(input(host, '.si-key input'), 'capy-saved');
    await click(button(host, 'Connect'));
    expect(state.connect.mock.calls).toEqual([['capy-saved', undefined]]);
  });

  it('opened and filled, sends the key with the server', async () => {
    const host = mount();
    await click(button(host, 'Advanced'));
    const [web, api] = [...host.querySelectorAll<HTMLInputElement>('.si-server input')];
    expect(host.textContent).toContain('Only for a non-production Capy environment');
    type(web!, 'https://capy.example.com/');
    type(api!, 'https://api.capy.example.com/api/v1');
    type(input(host, '.si-key input'), 'capy-staging');
    await click(button(host, 'Connect'));
    expect(state.connect.mock.calls).toEqual([['capy-staging', { web: 'https://capy.example.com', api: 'https://api.capy.example.com/api/v1' }]]);
  });

  it('catches a half-filled or plain-http server before sending anything', async () => {
    const host = mount();
    await click(button(host, 'Advanced'));
    const [web, api] = [...host.querySelectorAll<HTMLInputElement>('.si-server input')];
    type(input(host, '.si-key input'), 'capy-staging');
    type(web!, 'https://capy.example.com');
    await click(button(host, 'Connect'));
    expect(host.querySelector('.si-server .st-err')?.textContent).toBe('Give both the web address and the API address, or neither.');
    type(api!, 'http://api.capy.example.com/api/v1');
    await click(button(host, 'Connect'));
    expect(host.querySelector('.si-server .st-err')?.textContent).toBe('Use full https:// addresses.');
    expect(state.connect).not.toHaveBeenCalled();
  });

  it('shows the server’s refusal beside the server', async () => {
    state.connect.mockRejectedValueOnce(new Error('Capy turned the API key down at api.capy.example.com. A key works only on the Capy server it was made on.'));
    const host = mount();
    await click(button(host, 'Advanced'));
    const [web, api] = [...host.querySelectorAll<HTMLInputElement>('.si-server input')];
    type(web!, 'https://capy.example.com');
    type(api!, 'https://api.capy.example.com/api/v1');
    type(input(host, '.si-key input'), 'capy-prod-key');
    await click(button(host, 'Connect'));
    expect(host.querySelector('.si-server .st-err')?.textContent).toBe('Capy turned the API key down at api.capy.example.com. A key works only on the Capy server it was made on.');
  });

  it('shows a saved server on the closed Advanced button, and opens with it filled in', async () => {
    state.connections = [{ ...CAPY, server: { web: 'https://capy.example.com', api: 'https://api.capy.example.com/api/v1' } }];
    const host = mount();
    const [web, api] = [...host.querySelectorAll<HTMLInputElement>('.si-server input')];
    expect(web!.value).toBe('https://capy.example.com');
    expect(api!.value).toBe('https://api.capy.example.com/api/v1');
    await click(host.querySelector<HTMLElement>('.si-adv button')!);
    expect(host.querySelector('.si-adv button')!.textContent).toBe('Advanced: Capy server https://capy.example.com');
  });
});
