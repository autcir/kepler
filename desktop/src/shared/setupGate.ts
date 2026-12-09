// When a Mac window opens on first run or Setup (src/renderer/src/FirstRun.tsx, Setup.tsx) instead of the app, and when
// Tasks shows the getting-started checklist. Kept apart from the screens so the main process's relaunch tests
// (src/main/session.test.ts) check the very rules the window uses.
import type { ConfigState } from './bridge';

/**
 * Whether a window shows the first-run flow: on a Mac that has never had a deployment, and until the flow is finished,
 * even after it saved the URL and signed in partway through. A Mac set up before the flow existed has a URL and no
 * `welcome`, so it never sees it.
 */
export function showsFirstRun(cfg: ConfigState | null): boolean {
  if (!cfg) return false;
  return cfg.welcome === 'flow' || (!cfg.convexUrl && !cfg.welcome);
}

/** Whether Tasks shows the getting-started checklist: only on a Mac that went through the flow, until it's done or dismissed. */
export const showsChecklist = (cfg: ConfigState | null): boolean => cfg?.welcome === 'checklist';

/**
 * Whether a window shows Setup instead of the app. A Mac with a URL and a sign-in it can read goes straight to the app
 * on every launch; only the deployment refusing it, before anything loaded, brings it back here.
 */
export function needsSetup(cfg: ConfigState | null, conn: { ready: boolean; error: string | null }): boolean {
  if (!cfg?.convexUrl) return true;
  if (cfg.sessionUnreadable) return true;
  return !!conn.error && !conn.ready;
}
