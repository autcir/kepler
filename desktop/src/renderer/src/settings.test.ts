import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const saved = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as Storage;
});

const { handleNav, openCmdk } = await import('./actions');
const { getUI, openSettings, pushLayer, setUI } = await import('./store');
const { tabsStore } = await import('./tabsStore');
const { activeRoute, routeKey } = await import('./tabsModel');
const { openTab } = await import('./Tabs');

const keys = () => tabsStore.getState().tabs.map(routeKey);
const settingsTabs = () => tabsStore.getState().tabs.filter((tab) => tab.kind === 'settings');

beforeEach(() => {
  while (settingsTabs().length) tabsStore.close('settings');
  openTab({ kind: 'tasks' });
  tabsStore.add({ kind: 'cal' });
  tabsStore.select('tasks');
  setUI({ settingsSection: 'general', layers: [] });
});

describe('Settings opens as a tab', () => {
  it('opens a Settings tab right after the active tab and selects it', () => {
    openSettings();
    expect(keys()).toEqual(['tasks', 'settings', 'cal']);
    expect(activeRoute(tabsStore.getState())).toEqual({ kind: 'settings' });
  });

  it('focuses the open Settings tab instead of adding a second one', () => {
    openSettings();
    tabsStore.select('cal');
    openSettings();
    expect(settingsTabs()).toHaveLength(1);
    expect(tabsStore.getState().active).toBe('settings');
    expect(keys()).toEqual(['tasks', 'settings', 'cal']);
  });

  it('deep-links into a section, in a new tab or the open one', () => {
    openSettings('agents');
    expect(getUI().settingsSection).toBe('agents');
    tabsStore.select('tasks');
    openSettings('integrations');
    expect(getUI().settingsSection).toBe('integrations');
    expect(tabsStore.getState().active).toBe('settings');
    openSettings('models');
    expect(getUI().settingsSection).toBe('models');
    expect(settingsTabs()).toHaveLength(1);
  });

  it('opens on the section it showed last when no section is named', () => {
    openSettings('tags');
    tabsStore.close('settings');
    openSettings();
    expect(getUI().settingsSection).toBe('tags');
  });

  it('closes like any tab, leaving the others as they were', () => {
    openSettings('integrations');
    tabsStore.close();
    expect(keys()).toEqual(['tasks', 'cal']);
    expect(tabsStore.getState().active).toBe('cal');
  });

  it('closes overlays when it opens', () => {
    pushLayer({ kind: 'popover', type: 'display', right: 0, top: 0 });
    openSettings();
    expect(getUI().layers).toEqual([]);
  });
});

describe('every way in opens the Settings tab', () => {
  it('Settings… in the app menu (⌘, from the Mac menu bar)', () => {
    handleNav({ type: 'settings' });
    expect(tabsStore.getState().active).toBe('settings');
  });

  it('Settings… in the command menu, which closes the menu', () => {
    openCmdk();
    const menu = getUI().layers.at(-1);
    const item = menu?.type === 'menu' ? menu.spec.items('settings').find((o) => o.label === 'Settings…') : undefined;
    expect(item).toBeDefined();
    item!.run();
    expect(tabsStore.getState().active).toBe('settings');
    expect(getUI().layers).toEqual([]);
  });
});
