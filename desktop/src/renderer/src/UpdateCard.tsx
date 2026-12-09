// Update available: a card in the bottom-left corner, shown only while a different yoji is installed
// under the running one (main/bundle.ts). It stays out of the bottom-right, where yoji keeps the ⌘J panel and its pills.
// Restart to update writes the drafts and reopens yoji on the installed build; Not now hides it until the window reloads,
// and the yoji menu keeps Restart to Update meanwhile.
import { ArrowDownToLine } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useConfig } from './config';
import { draftSync, drafts } from './drafts';
import { bridge } from './platform';
import { useT } from '../../shared/i18n/react';

export function UpdateCard(): ReactElement | null {
  const ready = useConfig()?.updateReady ?? false;
  const [later, setLater] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const t = useT();
  if (!ready || later) return null;
  const restart = () => {
    setRestarting(true);
    drafts.flush();
    draftSync.flush();
    bridge.restartToUpdate();
  };
  return (
    <div className="upd" role="status">
      <span className="upd-ic" aria-hidden="true">
        <ArrowDownToLine size={14} strokeWidth={1.5} />
      </span>
      <div className="upd-t">
        <b>{t('shell.update.title')}</b>
        <p>{t('shell.update.ready')}</p>
        <p>{t('shell.update.hint')}</p>
      </div>
      <div className="upd-row">
        <button type="button" className="upd-go" disabled={restarting} onClick={restart}>
          {restarting ? t('shell.update.restarting') : t('shell.update.restart')}
        </button>
        <button type="button" className="upd-later" aria-label={t('shell.update.dismiss')} disabled={restarting} onClick={() => setLater(true)}>
          {t('shell.update.notNow')}
        </button>
      </div>
    </div>
  );
}
