// Runs before the app's modules load: picks the screen from ?screen= and writes the browser storage the real app
// restores from (connection, profile, tabs, display), so the first render is already the right page.
import { ME } from './fixtures';
import { screenFor } from './screens';
import { serializeTabs, type TabsState } from '../src/renderer/src/tabsModel';

export const SCREEN = screenFor(new URLSearchParams(location.search).get('screen'));

localStorage.clear();
localStorage.setItem('yoji.config', JSON.stringify({ convexUrl: 'https://yoji-post.invalid', theme: 'dark' }));
localStorage.setItem('yoji.profile', JSON.stringify(ME));
localStorage.setItem('yoji.agentsFilter', 'all');
if (SCREEN.prefs) localStorage.setItem('yoji.display', JSON.stringify(SCREEN.prefs));
const tabs: TabsState = { tabs: [{ kind: 'agents' }, { kind: 'inbox' }, { kind: 'tasks' }, { kind: 'cal' }], active: SCREEN.route };
localStorage.setItem('yoji.tabs', serializeTabs(tabs));
