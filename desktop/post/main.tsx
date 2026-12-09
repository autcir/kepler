// Yoji Post: the real Mac renderer on fixed sample data. Same boot as src/renderer/src/main.tsx, with the
// clock frozen and Convex answered from fixtures.ts.
import './clock';
import { SCREEN } from './seed';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/renderer/src/fonts.css';
import '../src/renderer/src/styles.css';
import './post.css';
import { App } from '../src/renderer/src/App';
import { setConfig } from '../src/renderer/src/config';
import { connect } from '../src/renderer/src/data';
import { bridge } from '../src/renderer/src/platform';
import { setUI } from '../src/renderer/src/store';
import { installTheme } from '../src/renderer/src/theme';
import { holdWorkingFrame } from './working';

installTheme();

async function boot() {
  const cfg = await bridge.getConfig();
  setConfig(cfg);
  document.documentElement.classList.add('view-main', 'yoji-post');
  document.documentElement.dataset.screen = SCREEN.id;
  connect(cfg.convexUrl);
  setUI({ page: SCREEN.route, ...SCREEN.ui });
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  holdWorkingFrame();
}

void boot();
