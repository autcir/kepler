import type { Theme } from './bridge';

export const WINDOW_BG = {
  light: '#f8fafc',
  dark: '#080d17',
} as const;

export function isTheme(value: unknown): value is Theme {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function resolveTheme(theme: Theme, systemDark: boolean): 'light' | 'dark' {
  if (theme === 'system') return systemDark ? 'dark' : 'light';
  return theme;
}
