import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './fonts.css';
import './styles.css';
import { App } from './App';
import { setAppVisible } from '../../shared/visibility';

const reportVisible = () => setAppVisible(document.visibilityState === 'visible');
reportVisible();
document.addEventListener('visibilitychange', reportVisible);

document.documentElement.classList.add('view-main');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
