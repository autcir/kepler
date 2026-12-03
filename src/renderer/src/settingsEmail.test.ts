// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '../../shared/accounts';
import type { ConfigState } from '../../shared/bridge';

// Every account made with a code (the claim code, pairing, or setting yoji up with a deploy key) has no
// email, and the main process's "signed in as" label (session.ts account) falls back to the deployment. Settings showed
// that label as the Email, and as who Devices is signed in as.

vi.mock('./platform', async (original) => ({ ...(await original<typeof import('./platform')>()), inElectron: true }));

const { SettingsProfile, EmailRow } = await import('./layers/SettingsProfile');
const { SettingsDevices } = await import('./layers/SettingsDevices');
const { setConfig } = await import('./config');
const { getUI, setUI } = await import('./store');

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement, root: ReturnType<typeof createRoot>;

const DEPLOYMENT = 'https://bright-otter-214.eu-west-1.convex.cloud';
const made = (email: string | null): Account => ({ id: 'a1', url: DEPLOYMENT, email, name: 'Mara Quinn', title: 'Studio Lumen', lastUsedAt: 1 });
/** What the main process sends for a code sign-in: account is session.ts's label, the deployment for want of an email. */
const signedIn = (email: string | null) => setConfig({ convexUrl: DEPLOYMENT, account: email ?? 'bright-otter-214.eu-west-1', accounts: { active: 'a1', list: [made(email)] } } as unknown as ConfigState);

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  setUI({ layers: [], toasts: [], profile: { ...getUI().profile, name: '', title: 'Studio Lumen' } });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (el: Parameters<typeof createElement>[0], props: object = {}) => act(() => root.render(createElement(el, props)));
const row = (title: string) => [...host.querySelectorAll('.st-row')].find((r) => r.querySelector('.st-rt b')?.textContent === title);
const button = (label: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === label)!;
const type = (input: HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

describe('Settings › Profile › Email', () => {
  it('says No email, with Add email, for an account made with a code, and never shows the deployment', () => {
    signedIn(null);
    render(SettingsProfile);
    const email = row('Email');
    expect(email?.querySelector('.st-rc')?.textContent).toBe('No emailAdd email…');
    expect(email?.textContent).not.toMatch(/bright-otter|convex/);
  });

  it('shows the email the owner added, with Change', () => {
    signedIn('mara@example.com');
    render(SettingsProfile);
    expect([row('Email')?.querySelector('.st-email')?.textContent, row('Email')?.querySelector('button')?.textContent]).toEqual(['mara@example.com', 'Change…']);
  });

  it('saves a real email on the deployment and refuses anything else', async () => {
    const onSave = vi.fn(async (_email: string) => undefined);
    render(EmailRow, { email: null, onSave });
    act(() => button('Add email…').click());
    const input = host.querySelector<HTMLInputElement>('input[type=email]')!;
    type(input, DEPLOYMENT);
    await act(async () => button('Save').click());
    expect(onSave).not.toHaveBeenCalled();
    expect(host.querySelector('[role=alert]')?.textContent).toBe('That isn’t an email address');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    type(input, '  mara@example.com ');
    await act(async () => button('Save').click());
    expect(onSave).toHaveBeenCalledWith('mara@example.com');
    expect(host.querySelector('input[type=email]')).toBeNull();
  });
});

describe('Settings › Devices › Account', () => {
  const signedInRow = () => [...host.querySelectorAll('.st-rt b')].map((b) => b.textContent).find((t) => t?.startsWith('Signed in'));

  it('says who is signed in by email, else by name, else just Signed in, never by deployment', () => {
    signedIn(null);
    render(SettingsDevices);
    expect(signedInRow()).toBe('Signed in');
    act(() => setUI({ profile: { ...getUI().profile, name: 'Mara Quinn' } }));
    expect(signedInRow()).toBe('Signed in as Mara Quinn');
    act(() => signedIn('mara@example.com'));
    expect(signedInRow()).toBe('Signed in as mara@example.com');
  });
});
