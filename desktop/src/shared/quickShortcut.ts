import { DEFAULT_SHORTCUT } from './bridge';

// Ctrl+Space switches the input method on Windows and Linux, so a PC asks for Ctrl+Alt+Space;
// a Mac keeps ⌃Space, where it is free.
const PC_SHORTCUT = 'Control+Alt+Space';

export function defaultShortcut(pcKeys: boolean): string {
  return pcKeys ? PC_SHORTCUT : DEFAULT_SHORTCUT;
}
