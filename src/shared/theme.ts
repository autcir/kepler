// Light and dark: which one a window shows, and the colour behind the page before it paints.
import type { Theme } from './bridge';

export type Scheme = 'light' | 'dark';

export const THEMES: Theme[] = ['system', 'light', 'dark'];

export const isTheme = (v: unknown): v is Theme => THEMES.includes(v as Theme);

export const resolveTheme = (theme: Theme, systemDark: boolean): Scheme => (theme === 'system' ? (systemDark ? 'dark' : 'light') : theme);

/** --bg in styles.css for each scheme, as the window background so nothing flashes the other theme. */
export const WINDOW_BG: Record<Scheme, string> = { dark: '#0a0a0b', light: '#f5f5f4' };
