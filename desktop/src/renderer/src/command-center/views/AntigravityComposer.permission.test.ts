// @vitest-environment jsdom
// The level of a conversation is always beside the input, and a choice of level is never sent as a message.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { Permission, PermissionLevel } from '../../../../shared/permission';
import { AntigravityComposer } from './AntigravityComposer';

let host: HTMLDivElement;
let root: Root;
const choose = vi.fn(async (_level: PermissionLevel, _confirmed?: boolean) => undefined);
const submit = vi.fn(async () => undefined);
const toast = vi.fn();
const noop = (): void => undefined;
const asyncNoop = async (): Promise<void> => undefined;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Element.prototype.scrollIntoView = noop;
  window.matchMedia = ((media: string) => ({ matches: false, media, addEventListener: noop, removeEventListener: noop })) as unknown as typeof window.matchMedia;
});

beforeEach(() => {
  vi.clearAllMocks();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const mount = (more: Record<string, unknown> = {}): void => {
  const props = {
    compact: false,
    busy: false,
    canManage: true,
    composerMode: 'planning',
    onChangeMode: noop,
    permission: { permission: null, level: null, choose: asyncNoop, settle: asyncNoop },
    begun: false,
    selectedModelId: '',
    onChangeModelId: noop,
    effort: 'high',
    onChangeEffort: noop,
    selectedAgentId: '',
    onChangeAgentId: noop,
    dockCliId: '',
    onChangeCliId: noop,
    cliModel: '',
    onChangeCliModel: noop,
    machines: [],
    machineId: '',
    onChangeMachineId: noop,
    projects: [],
    projectId: '',
    onSelectProject: noop,
    selectedVerticalId: '',
    onChangeVerticalId: noop,
    dockPrompt: '',
    onChangePrompt: noop,
    herdrCatalog: [],
    verticals: [],
    repositories: [],
    onSelectRepoId: noop,
    onSubmit: asyncNoop,
    onSpawnSquad: asyncNoop,
    onProbeCapabilities: asyncNoop,
    onOpenMandateForm: noop,
    ...more,
  };
  act(() => root.render(createElement(AntigravityComposer, props as unknown as Parameters<typeof AntigravityComposer>[0])));
};

const owner = (more: Partial<Permission> = {}): Permission => ({
  level: 'act', freeUntil: null, starting: 'act', choices: ['watch', 'ask', 'act', 'free'], noFence: false, ...more,
});
const show = (permission: Permission, dockPrompt = ''): void =>
  mount({ permission: { permission, level: permission.level, choose, settle: asyncNoop }, begun: true, dockPrompt, onSubmit: submit, onToast: toast });
const pill = (): HTMLButtonElement => host.querySelector<HTMLButtonElement>('button[aria-label^="Permissions: "]')!;
const press = (name: string): void => {
  const found = [...document.querySelectorAll('button')].filter((button) => button.textContent?.startsWith(name));
  expect(found, name).toHaveLength(1);
  act(() => found[0].click());
};
const send = (): void => act(() => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));

it('names the level, and the time left without brakes', () => {
  show(owner());
  expect(pill().textContent).toBe('Works alone');
  show(owner({ level: 'free', freeUntil: new Date(Date.now() + 90 * 60_000).toISOString() }));
  expect(pill().textContent).toBe('No brakes · 1 h 30 min');
});

it('takes the brakes off only after a yes', () => {
  show(owner());
  act(() => pill().click());
  press('No brakes');
  expect(choose).not.toHaveBeenCalled();
  press('Cancel');
  expect(choose).not.toHaveBeenCalled();
  act(() => pill().click());
  press('No brakes');
  press('Take the brakes off');
  expect(choose.mock.calls).toEqual([['free', true]]);
});

it('reads the command in both languages and sends nothing', () => {
  show(owner(), '/permessi chiede');
  send();
  expect(choose.mock.calls).toEqual([['ask']]);
  show(owner(), '/permissions');
  send();
  expect(document.querySelectorAll('[role="menuitemradio"]')).toHaveLength(4);
  expect(submit).not.toHaveBeenCalled();
  show(owner(), 'what are permissions?');
  send();
  expect(submit).toHaveBeenCalledTimes(1);
});

it('says why a level is closed', () => {
  show(owner({ level: 'ask', choices: ['watch', 'ask'], noFence: true }), '/permissions no brakes');
  send();
  expect(choose).not.toHaveBeenCalled();
  const closed = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')].filter((item) => item.disabled);
  expect(closed.map((item) => item.textContent)).toEqual([
    expect.stringContaining('install bubblewrap'),
    expect.stringContaining('install bubblewrap'),
  ]);
});
