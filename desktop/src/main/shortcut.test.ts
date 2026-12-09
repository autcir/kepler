import { describe, expect, it, vi } from 'vitest';
import { defaultShortcut } from '../shared/quickShortcut';

vi.mock('electron', () => ({ globalShortcut: { register: () => true, unregister: vi.fn() } }));
const { onWayland, prettyShortcut } = await import('./shortcut');

describe('the quick add shortcut on each platform', () => {
  it('starts on ⌃Space on a Mac and Ctrl+Alt+Space on Windows and Linux, where Ctrl+Space switches input methods', () => {
    expect(defaultShortcut(false)).toBe('Control+Space');
    expect(defaultShortcut(true)).toBe('Control+Alt+Space');
  });

  it('names the keys the way each platform does', () => {
    expect(prettyShortcut('Control+Space', 'darwin')).toBe('⌃Space');
    expect(prettyShortcut('Control+Alt+Space', 'win32')).toBe('Ctrl+Alt+Space');
    expect(prettyShortcut('Super+Shift+K', 'win32')).toBe('Win+Shift+K');
    expect(prettyShortcut('Super+K', 'linux')).toBe('Super+K');
  });

  it('knows a Wayland session from its environment', () => {
    expect(onWayland({ XDG_SESSION_TYPE: 'wayland' })).toBe(process.platform === 'linux');
    expect(onWayland({ XDG_SESSION_TYPE: 'x11' })).toBe(false);
  });
});
