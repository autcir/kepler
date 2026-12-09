import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts.css';
import './styles.css';
import { App } from './App';
import { getConfig, setConfig } from './config';
import { bridge } from './platform';
import { installTheme } from './theme';
import { setAppVisible } from '../../shared/visibility';
import { guardFileDrops } from './paneDrop';

const TrayApp = lazy(() => import('./TrayApp').then((m) => ({ default: m.TrayApp })));
const QuickWindow = lazy(() => import('./QuickWindow').then((m) => ({ default: m.QuickWindow })));

installTheme();

// A file dropped where nothing takes it must not open in the window.
guardFileDrops();

/** Polling pauses while the window is hidden or minimised (Electron reports that as document visibility). */
const reportVisible = () => setAppVisible(document.visibilityState === 'visible');
reportVisible();
document.addEventListener('visibilitychange', reportVisible);

const view = location.hash.replace(/^#\/?/, '') || 'main';

async function boot() {
  const cfg = await bridge.getConfig();
  setConfig(cfg);
  if (bridge.isMac) document.documentElement.classList.add('mac');
  if (bridge.os === 'windows' || bridge.os === 'linux') document.documentElement.classList.add(`os-${bridge.os}`);
  document.documentElement.classList.add(`view-${view}`);
  if (view !== 'main' && cfg.convexUrl) {
    const { connect } = await import('./data');
    connect(cfg.convexUrl, !!cfg.account);
  }
  bridge.onConfig((c) => {
    const prev = getConfig();
    setConfig(c);
    if (view !== 'main' && c.convexUrl && (c.convexUrl !== prev?.convexUrl || c.account !== prev?.account)) {
      void import('./data').then(({ connect }) => connect(c.convexUrl, !!c.account));
    }
  });
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {view === 'tray' ? (
        <Suspense fallback={null}><TrayApp /></Suspense>
      ) : view === 'quick' ? (
        <Suspense fallback={null}><QuickWindow /></Suspense>
      ) : (
        <App />
      )}
    </StrictMode>,
  );
}

void boot();
