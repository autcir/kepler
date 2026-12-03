import { useSyncExternalStore } from 'react';
import { DEFAULT_SHORTCUT, DEFAULT_THEME, type ConfigState, type Theme } from '../../shared/bridge';

let cfg: ConfigState | null = null;
const listeners = new Set<() => void>();

export const getConfig = (): ConfigState | null => cfg;
export function setConfig(c: ConfigState): void {
  cfg = c;
  for (const l of listeners) l();
}
export const subscribeConfig = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useConfig = (): ConfigState | null => useSyncExternalStore(subscribeConfig, getConfig);
export const useTheme = (): Theme => useConfig()?.theme ?? DEFAULT_THEME;
export const useShortcut = (): string => useConfig()?.shortcut || DEFAULT_SHORTCUT;
