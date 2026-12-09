// New sign-ins to this account on other devices (account:signIns), in a card in the bottom-left corner until this
// device dismisses them. It stays up rather than fading like a toast, since it's a security notice. Review devices opens
// Settings › Devices, where a device you don't know can be signed out; both buttons dismiss every notice up to the
// newest. The main process also shows a notification for each (main/notify.ts).
import { ShieldAlert } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { api } from '../../../convex/_generated/api';
import { signInNoticeText } from '../../shared/claim';
import { whenAt } from '../../shared/time';
import { useConfig } from './config';
import { getClient } from './data';
import { useLive } from './layers/SettingsDevices';
import { openSettings } from './store';
import { useT } from '../../shared/i18n/react';

export function SignInNotices(): ReactElement | null {
  const cfg = useConfig();
  const live = useLive(api.account.signIns, cfg?.account ? {} : null);
  const [upTo, setUpTo] = useState(0);
  const t = useT();
  const list = (live.data ?? []).filter((s) => s.at > upTo);
  const newest = list[0];
  if (!newest) return null;
  const { title, body } = signInNoticeText(newest, whenAt(newest.at), t);
  const seen = () => {
    setUpTo(newest.at);
    void getClient()?.mutation(api.account.seenSignIns, { upTo: newest.at }).catch(() => undefined);
  };
  const more = list.length - 1;
  return (
    <div className="upd sgn" role="status">
      <span className="upd-ic" aria-hidden="true">
        <ShieldAlert size={14} strokeWidth={1.5} />
      </span>
      <div className="upd-t">
        <b>{title}</b>
        <p>{body}</p>
        {more ? <p>{t('shell.signIns.more', { count: more })}</p> : null}
      </div>
      <div className="upd-row">
        <button
          type="button"
          className="upd-go"
          onClick={() => {
            seen();
            openSettings('devices');
          }}
        >
          {t('shell.signIns.review')}
        </button>
        <button type="button" className="upd-later" aria-label={t('shell.signIns.dismiss')} onClick={seen}>
          {t('shell.dismiss')}
        </button>
      </div>
    </div>
  );
}
