// Pairing a new device from this computer. Only the main process starts it (session.ts pairingCode), and only after the
// person says yes in a dialog the app draws itself, so a page that got into a window can't mint a code unseen.
import { dialog, type BaseWindow, type MessageBoxOptions } from 'electron';
import type { PairingStart } from '../shared/bridge';
import { t } from '../shared/i18n';
import { pairingCode } from './session';

let asking: Promise<PairingStart> | null = null;

/**
 * Asks "Pair a new device?" over `win` and, on yes, starts pairing: the code and when it expires, why it couldn't, or
 * null when the person said no. Cancel is the default button, so Return alone never says yes, and a second ask while
 * the dialog is open shares its answer instead of stacking another.
 */
export function pairDevice(win: BaseWindow | null): Promise<PairingStart> {
  return (asking ??= ask(win).finally(() => {
    asking = null;
  }));
}

async function ask(win: BaseWindow | null): Promise<PairingStart> {
  const options: MessageBoxOptions = {
    type: 'question',
    message: t('settings.pair.confirm'),
    detail: t('settings.pair.confirmBody'),
    buttons: [t('settings.pair.show'), t('settings.cancel')],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  };
  const { response } = await (win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options));
  if (response !== 0) return null;
  const got = await pairingCode();
  return typeof got === 'string' ? { error: got } : got;
}
