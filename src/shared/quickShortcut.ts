import { DEFAULT_SHORTCUT } from './bridge';

/**
 * Quick add's shortcut on a fresh install. Off the Mac ⌃Space is taken: it switches input methods on CJK Windows and in
 * fcitx on Linux, so Windows and Linux (`pc`) start on Ctrl+Alt+Space.
 */
export const defaultShortcut = (pc: boolean): string => (pc ? 'Control+Alt+Space' : DEFAULT_SHORTCUT);
