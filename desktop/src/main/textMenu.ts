import { Menu, type BrowserWindow, type ContextMenuParams, type MenuItemConstructorOptions } from 'electron';
import { t } from '../shared/i18n';

/**
 * Electron draws no right-click menu of its own, so selected text had no Copy. This is the native one: Copy on a
 * selection, and Cut, Copy, Paste and Select All in a field. A right-click the page handles itself (a task's menu, a
 * picture's, an agent chip's Clear) prevents the default and never gets here.
 */
export function textMenuItems(p: Pick<ContextMenuParams, 'isEditable' | 'selectionText' | 'editFlags'>): MenuItemConstructorOptions[] {
  if (p.isEditable) {
    return [
      { role: 'cut', label: t('shell.menu.cut'), enabled: p.editFlags.canCut },
      { role: 'copy', label: t('shell.menu.copy'), enabled: p.editFlags.canCopy },
      { role: 'paste', label: t('shell.menu.paste'), enabled: p.editFlags.canPaste },
      { type: 'separator' },
      { role: 'selectAll', label: t('shell.menu.selectAll'), enabled: p.editFlags.canSelectAll },
    ];
  }
  return p.selectionText.trim() ? [{ role: 'copy', label: t('shell.menu.copy') }] : [];
}

export function textMenu(w: BrowserWindow): void {
  w.webContents.on('context-menu', (_e, p) => {
    const items = textMenuItems(p);
    if (items.length) Menu.buildFromTemplate(items).popup({ window: w });
  });
}
