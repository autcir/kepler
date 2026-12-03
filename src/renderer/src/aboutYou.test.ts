// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Me } from '../../../convex/account';

// First run's About you step, after the device signs in: the owner's name and email, saved on the deployment
// through account.setDetails. The email is recommended, checked before it's sent, and Skip saves nothing.

const live = vi.hoisted(() => ({ me: undefined as Me | undefined, mutation: vi.fn(async (_ref: unknown, _args: unknown) => null) }));
vi.mock('./layers/SettingsDevices', async (original) => ({ ...(await original<typeof import('./layers/SettingsDevices')>()), useLive: () => ({ data: live.me }) }));
vi.mock('./data', async (original) => ({ ...(await original<typeof import('./data')>()), getClient: () => ({ mutation: live.mutation }) }));

const { AboutYou } = await import('./AboutYou');

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
const onNext = vi.fn();

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  live.me = { email: null, name: '', title: '', photo: '' };
  live.mutation.mockClear();
  onNext.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = () => act(() => root.render(createElement(AboutYou, { onNext })));
const field = (type: string) => host.querySelector<HTMLInputElement>(type === 'email' ? 'input[type=email]' : 'input[autocomplete=name]')!;
const type = (input: HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
const press = (label: string) => act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent === label)!.click());
const sent = () => live.mutation.mock.calls.map(([, args]) => args);

describe('first run › About you', () => {
  it('asks for a name and an email, the email recommended, with Skip and Continue', () => {
    render();
    expect(host.querySelector('h1')?.textContent).toBe('Your name and email');
    expect([...host.querySelectorAll('.fr-field > span')].map((s) => s.textContent)).toEqual(['Name', 'EmailRecommended']);
    expect([...host.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Skip for now', 'Continue']);
    expect(host.textContent).not.toMatch(/[–—]/);
  });

  it('fills in what the deployment already has, such as the name given when the claim code made the owner', () => {
    live.me = { email: null, name: 'Mara Quinn', title: '', photo: '' };
    render();
    expect([field('name').value, field('email').value]).toEqual(['Mara Quinn', '']);
  });

  it('refuses an email that isn’t one, inline, without saving or moving on', async () => {
    render();
    type(field('name'), 'Mara Quinn');
    for (const bad of ['https://bright-otter-214.convex.cloud', 'mara@', 'mara']) {
      type(field('email'), bad);
      await press('Continue');
      expect(host.querySelector('[role=alert]')?.textContent).toBe('That isn’t an email address');
      expect(field('email').getAttribute('aria-invalid')).toBe('true');
    }
    expect(sent()).toEqual([]);
    expect(onNext).not.toHaveBeenCalled();
    type(field('email'), 'mara@example.com');
    expect(host.querySelector('[role=alert]')).toBeNull();
  });

  it('saves the name and the email, trimmed and lowercased, then moves on', async () => {
    render();
    type(field('name'), '  Mara Quinn ');
    type(field('email'), ' Mara@Example.com ');
    await press('Continue');
    expect(sent()).toEqual([{ name: 'Mara Quinn', email: 'mara@example.com' }]);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('takes a name without an email, since the email is only recommended', async () => {
    render();
    type(field('name'), 'Mara Quinn');
    await press('Continue');
    expect(sent()).toEqual([{ name: 'Mara Quinn' }]);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('Skip moves on and saves nothing, even with something typed', async () => {
    render();
    type(field('name'), 'Mara Quinn');
    type(field('email'), 'not an email');
    await press('Skip for now');
    expect(sent()).toEqual([]);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('keeps the step and says why when the deployment refuses', async () => {
    live.mutation.mockRejectedValueOnce(new Error('Uncaught ConvexError: This deployment has no owner yet.\n  at handler'));
    render();
    type(field('email'), 'mara@example.com');
    await press('Continue');
    expect(host.querySelector('[role=alert]')?.textContent).toBe('This deployment has no owner yet.');
    expect(onNext).not.toHaveBeenCalled();
  });
});
