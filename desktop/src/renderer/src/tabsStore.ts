// The window's one tab store, kept apart from Tabs.tsx so the UI store can open a tab (Settings) without importing the strip.
import { createTabsStore } from './tabsModel';

function browserStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export const tabsStore = createTabsStore(browserStorage());
