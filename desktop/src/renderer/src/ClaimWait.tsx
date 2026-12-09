// The wait after a claim code that needs the owner's yes (shared/claim.ts): what to check on the computer running
// setup, the time left, and Cancel. Every sign-in form shows it in place of its fields: first run's Account step,
// Setup and Add account (ServerForm), and Settings › Devices.
import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { SignInResult, SignInWait } from '../../shared/bridge';
import { bridge } from './platform';
import { rich } from '../../shared/i18n/rich';
import { useT } from '../../shared/i18n/react';

/** "2:41" left on a code or a request. */
export const countdown = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * A sign-in that may wait for the owner's yes. `run` answers null once signed in, why not, or '' after Cancel; `wait`
 * is set meanwhile, for the form to show ClaimWaiting. A form that goes away while it waits takes the request back.
 */
export function useSignIn(): { wait: SignInWait | null; run: (start: () => Promise<SignInResult>) => Promise<string | null> } {
  const [wait, setWait] = useState<SignInWait | null>(null);
  const waiting = useRef(false);
  useEffect(() => () => {
    if (waiting.current) void bridge.cancelSignIn();
  }, []);
  const run = async (start: () => Promise<SignInResult>): Promise<string | null> => {
    const r = await start();
    if (!r || typeof r === 'string') return r;
    waiting.current = true;
    setWait(r.wait);
    try {
      return await bridge.finishSignIn();
    } finally {
      waiting.current = false;
      setWait(null);
    }
  };
  return { wait, run };
}

export function ClaimWaiting({ wait }: { wait: SignInWait }): ReactElement {
  const [now, setNow] = useState(() => Date.now());
  const t = useT();
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="cw" role="status">
      <b className="cw-h">{t('shell.claim.title')}</b>
      <p className="cw-p">
        {rich(t('shell.claim.asking'), { device: <b>{wait.device}</b>, check: <b className="cw-check">{wait.check}</b> })}
      </p>
      <div className="cw-foot">
        <span className="fr-spin" aria-hidden="true" />
        <span className="cw-left">{t('shell.claim.waiting', { time: countdown(wait.until - now) })}</span>
        <button type="button" className="btn" onClick={() => void bridge.cancelSignIn()}>
          {t('settings.cancel')}
        </button>
      </div>
    </div>
  );
}
