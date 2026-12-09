// macOS leaves a window's native fullscreen Space behind as a black screen when the window is
// hidden while still fullscreen (electron/electron#39572, #20263, #6033). So hiding first leaves
// fullscreen, waits for leave-full-screen, then hides, and the next show goes back to fullscreen.
import type { BrowserWindow } from 'electron';

/** How long to wait for leave-full-screen before giving up. The window then hides only if it did leave fullscreen. */
export const LEAVE_TIMEOUT_MS = 3000;

const pendingHide = new WeakMap<BrowserWindow, () => void>();
const hiddenFromFullScreen = new WeakSet<BrowserWindow>();

/** Hides a window. From native fullscreen it leaves fullscreen first and hides once that animation ends. */
export function hideWindow(w: BrowserWindow): void {
  if (w.isDestroyed() || pendingHide.has(w)) return;
  if (!w.isFullScreen()) return w.hide();
  hiddenFromFullScreen.add(w);
  const settle = () => {
    clearTimeout(timer);
    w.removeListener('leave-full-screen', onLeave);
    pendingHide.delete(w);
  };
  const onLeave = () => {
    settle();
    if (!w.isDestroyed()) w.hide();
  };
  const timer = setTimeout(() => {
    settle();
    if (!w.isDestroyed() && !w.isFullScreen()) w.hide();
  }, LEAVE_TIMEOUT_MS);
  pendingHide.set(w, settle);
  w.on('leave-full-screen', onLeave);
  w.setFullScreen(false);
}

/** Shows a window, back in fullscreen when it was hidden from there. Showing during the exit animation cancels the hide. */
export function showWindow(w: BrowserWindow): void {
  pendingHide.get(w)?.();
  w.show();
  if (hiddenFromFullScreen.delete(w)) w.setFullScreen(true);
}
