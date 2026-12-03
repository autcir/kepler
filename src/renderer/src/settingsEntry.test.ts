// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./integrationsData', async (original) => ({ ...(await original<typeof import('./integrationsData')>()), useCaptains: () => ({ captains: [] }) }));

const { AccountMenu } = await import('./layers/AccountMenu');
const { SettingsAgent } = await import('./layers/SettingsAgent');
const { getUI, setUI } = await import('./store');
const { tabsStore } = await import('./tabsStore');

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement, root: ReturnType<typeof createRoot>;

function click(element: Parameters<typeof createElement>[0], props: object, label: string): void {
  act(() => root.render(createElement(element, props)));
  const button = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(label));
  expect(button).toBeDefined();
  act(() => button!.click());
}

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  setUI({ settingsSection: 'general', layers: [] });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (tabsStore.getState().tabs.some((tab) => tab.kind === 'settings')) tabsStore.close('settings');
});

describe('clicking into Settings', () => {
  it('Settings in the profile-row menu opens the Settings tab', () => {
    setUI({ settingsSection: 'models' });
    click(AccountMenu, { left: 0, bottom: 0, width: 240 }, 'Settings');
    expect(tabsStore.getState().active).toBe('settings');
    expect(getUI().settingsSection).toBe('models');
  });

  it('Change in Chats on Settings › yoji Agent opens Settings › Chats', () => {
    click(SettingsAgent, {}, 'Change in Chats');
    expect(tabsStore.getState().active).toBe('settings');
    expect(getUI().settingsSection).toBe('chats');
  });
});
