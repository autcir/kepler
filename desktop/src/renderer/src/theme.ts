// Puts the resolved theme on <html data-theme>, following macOS live while the appearance is System.
import { DEFAULT_THEME, type Theme } from '../../shared/bridge';
import { resolveTheme } from '../../shared/theme';
import { getConfig, setConfig, subscribeConfig } from './config';
import { errorText } from './data';
import { bridge } from './platform';
import { toast } from './store';

const systemDark = matchMedia('(prefers-color-scheme: dark)');

const apply = () => {
  document.documentElement.dataset.theme = resolveTheme(getConfig()?.theme ?? DEFAULT_THEME, systemDark.matches);
};

/** Runs before the first render. In the Mac app the main process has already set nativeTheme, so the media query is right even before the config loads. */
export function installTheme(): void {
  apply();
  systemDark.addEventListener('change', apply);
  subscribeConfig(apply);
}

export async function setTheme(theme: Theme): Promise<void> {
  try {
    setConfig(await bridge.saveConfig({ theme }));
  } catch (e) {
    toast(errorText(e), false, 'error');
  }
}
