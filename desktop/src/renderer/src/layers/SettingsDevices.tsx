// Settings › Devices: the server this Mac connects to, this Mac's yoji account (sign in with a code, or create the deployment's owner account), pairing
// another device with a one-time code, every device signed in to the account, each with its own sign-out, and the
// phones receiving notifications, each with Remove.
import { useEffect, useState, type ReactElement } from 'react';
import { getFunctionName, type FunctionArgs, type FunctionReference, type FunctionReturnType } from 'convex/server';
import { api } from '../../../../convex/_generated/api';
import { deploymentName } from '../../../shared/accounts';
import { ago } from '../../../shared/integrations';
import { monthDay } from '../../../shared/time';
import { getConfig, setConfig, useConfig } from '../config';
import { connect, errorText, getClient, useConn } from '../data';
import { ClaimWaiting, countdown, useSignIn } from '../ClaimWait';
import { bridge, inElectron, thisDevice } from '../platform';
import { toast, useUI } from '../store';
import { t as tr } from '../../../shared/i18n';
import { useT } from '../../../shared/i18n/react';

type Live<T> = { data?: T; error?: string };
type Device = FunctionReturnType<typeof api.account.devices>[number];
type Phone = FunctionReturnType<typeof api.push.phones>[number];

/** A query on the window's connection, with its error as text rather than a throw (an older deployment lacks it). */
export function useLive<Q extends FunctionReference<'query'>>(ref: Q, args: FunctionArgs<Q> | null): Live<FunctionReturnType<Q>> {
  const cfg = useConfig();
  const [state, setState] = useState<Live<FunctionReturnType<Q>>>({});
  const on = JSON.stringify(args);
  const name = getFunctionName(ref);
  useEffect(() => {
    const client = getClient();
    if (!client || !args) return setState({});
    const watch = client.watchQuery(ref, args);
    const read = () => {
      try {
        const data = watch.localQueryResult();
        if (data !== undefined) setState({ data });
      } catch (e) {
        setState({ error: errorText(e) });
      }
    };
    read();
    return watch.onUpdate(read);
  }, [name, on, cfg?.convexUrl, cfg?.account]);
  return state;
}

const day = (ms: number) => monthDay(new Date(ms));

/** "Signed in Nov 15 · Active 3h ago" for a device row. */
export const deviceLine = (signedInAt: number, activeAt: number, now: number): string => tr('settings.devices.line', { date: day(signedInAt), ago: ago(activeAt, now) });

/** "Added Nov 15 by Studio Mac · …a1b2" for a phone row, saying how it was added so a stranger's phone stands out. */
export const phoneLine = (p: Phone, now: number): string => {
  const added = p.via === 'session' ? tr('settings.devices.phoneLineBy', { date: day(p.registeredAt), device: p.device || tr('settings.devices.aSignedInDevice') }) : tr('settings.devices.phoneLineOld', { date: day(p.registeredAt) });
  const paused = p.pausedUntil && p.pausedUntil > now ? ` · ${tr('settings.devices.paused')}` : '';
  return `${added}${paused} · …${p.tail}`;
};

/**
 * Pair a device: a one-time code for another device to sign in with, the server it types first, and how long the code
 * has left, in the words the new device's pairing steps quote (Settings, Devices, Pair a device, Show a code). The code's
 * row going away before it expires means it was used or guessed out (convex/pairing.ts); a device that wasn't on the
 * account when the code was shown is the one that paired with it. The main process starts pairing (bridge startPairing),
 * after the person says yes in its own dialog, since only it holds the refresh token the deployment asks for.
 */
function PairDevice({ url, devices }: { url: string; devices: Device[] }): ReactElement {
  const [shown, setShown] = useState<{ code: string; expiresAt: number; before: string[] } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const live = useLive(api.pairing.live, shown ? {} : null);
  const t = useT();
  useEffect(() => {
    if (!shown) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [shown]);
  const start = async () => {
    const next = await bridge.startPairing().catch((e: unknown) => ({ error: errorText(e) }));
    if (!next) return;
    if ('error' in next) return toast(next.error, false, 'error');
    setShown({ ...next, before: devices.map((d) => d.id) });
    setNow(Date.now());
  };
  const stop = async () => {
    setShown(null);
    await getClient()?.mutation(api.pairing.cancel, {}).catch(() => undefined);
  };
  const expired = !!shown && now >= shown.expiresAt;
  const used = !!shown && !expired && live.data === null;
  const paired = used ? devices.find((d) => !shown.before.includes(d.id)) : undefined;
  return (
    <div className="st-card">
      <div className="st-row">
        <div className="st-rt">
          <b>{t('settings.pair')}</b>
          <span>{t('settings.pair.desc')}</span>
        </div>
        <div className="st-rc">
          {shown && !used && !expired ? (
            <button className="btn" onClick={() => void stop()}>
              {t('settings.cancel')}
            </button>
          ) : (
            <button className="btn" onClick={() => void start()}>
              {t(shown ? 'settings.pair.new' : 'settings.pair.show')}
            </button>
          )}
        </div>
      </div>
      {shown ? (
        <div className="st-row pair">
          <div className="st-rt">
            <span>{t('settings.pair.server')}</span>
            <b className="pair-url">{deploymentName(url)}</b>
          </div>
          <div className="st-rt">
            <span>{t('settings.pair.code')}</span>
            <b className={`pair-code ${used || expired ? 'done' : ''}`}>{shown.code}</b>
          </div>
          <div className="st-rt pair-left">
            <span>{paired ? t('settings.pair.pairedWith', { name: paired.name }) : used ? t('settings.pair.used') : expired ? t('settings.pair.expired') : t('settings.pair.worksOnce', { time: countdown(shown.expiresAt - now) })}</span>
            {used || expired ? null : <span>{t('settings.pair.onDevice')}</span>}
          </div>
        </div>
      ) : null}
    </div>
  );
}


/** The Convex deployment this Mac connects to: its status, and its URL to change (what the Connection page was). */
function Server(): ReactElement {
  const cfg = useConfig(), conn = useConn();
  const t = useT();
  const [url, setUrl] = useState(cfg?.convexUrl ?? '');
  const dirty = url.trim() !== (cfg?.convexUrl ?? '');
  const save = async () => {
    const before = getConfig();
    try {
      const next = await bridge.saveConfig({ convexUrl: url.trim() });
      setConfig(next);
      if (before && before.convexUrl === next.convexUrl) return;
      connect(next.convexUrl, !!next.account);
      toast(t('settings.server.saved'));
    } catch (e) {
      toast(errorText(e), false, 'error');
    }
  };
  return (
    <>
      <h2 className="st-h2">{t('settings.server')}</h2>
      <div className="st-card" onKeyDown={(e) => e.key === 'Enter' && dirty && void save()}>
        <div className="st-row">
          <div className="st-rt">
            <b>{t('settings.connection.status')}</b>
          </div>
          <div className="st-rc">
            <span className="st-status">
              <i className={conn.error ? 'bad' : conn.ready ? 'ok' : ''} />
              {conn.error ?? t(conn.ready ? 'settings.connection.connected' : 'settings.connection.connecting')}
            </span>
          </div>
        </div>
        <div className="st-row">
          <div className="st-rt">
            <b>{t('settings.connection.url')}</b>
            <span>{t('settings.server.urlDesc')}</span>
          </div>
          <div className="st-rc">
            <input className="st-in" value={url} spellCheck={false} aria-label={t('settings.connection.url')} placeholder="https://your-deployment.convex.cloud" onChange={(e) => setUrl(e.target.value)} />
            {dirty ? (
              <button className="btn pri" onClick={() => void save()}>
                {t('settings.save')}
              </button>
            ) : null}
          </div>
        </div>
      </div>
      {cfg?.secretsInFile ? <p className="st-note">{t('settings.connection.unencrypted')}</p> : null}
    </>
  );
}

export function SettingsDevices(): ReactElement {
  const cfg = useConfig();
  const status = useLive(api.account.status, {});
  const listed = !!status.data?.hasOwner && !!cfg?.account;
  const devices = useLive(api.account.devices, listed ? {} : null);
  const phones = useLive(api.push.phones, listed ? {} : null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { wait, run } = useSignIn();
  const t = useT();
  const { profile } = useUI();
  const who = cfg?.accounts.list.find((a) => a.id === cfg.accounts.active)?.email || profile.name.trim();
  const creating = status.data ? !status.data.hasOwner : false;
  const needsCode = !creating || !!status.data?.claimNeedsCode;

  const refresh = async () => setConfig(await bridge.getConfig());
  const signIn = async () => {
    if (busy || (needsCode && !code.trim())) return;
    setBusy(true);
    setError(null);
    const why = await run(() => bridge.signIn({ code }));
    setBusy(false);
    if (why !== null) return setError(why || null);
    setCode('');
    await refresh();
    toast(creating ? t('settings.devices.created', { device: thisDevice() }) : t('settings.devices.signedIn'), false, 'success');
  };
  const signOutHere = async () => {
    await bridge.signOut();
    await refresh();
    toast(t('settings.devices.signedOut'), false, 'success');
  };
  const signOutDevice = async ({ id, name }: Device) => {
    const client = getClient();
    if (!client) return;
    try {
      await client.mutation(api.account.signOutDevice, { id });
      toast(t('settings.devices.signedOutName', { name }), false, 'success');
    } catch (e) {
      toast(errorText(e), false, 'error');
    }
  };

  const signOutOthers = async () => {
    const client = getClient();
    if (!client) return;
    try {
      const n = await client.mutation(api.account.signOutOtherDevices, {});
      toast(n ? t('settings.devices.signedOutOthers', { count: n }) : t('settings.devices.noOthers'), false, 'success');
    } catch (e) {
      toast(errorText(e), false, 'error');
    }
  };

  const removePhone = async (p: Phone) => {
    const client = getClient();
    if (!client) return;
    try {
      await client.mutation(api.push.remove, { id: p.id });
      toast(t('settings.devices.phoneRemoved', { name: p.name || t('settings.devices.thatPhone') }), false, 'success');
    } catch (e) {
      toast(errorText(e), false, 'error');
    }
  };

  const now = Date.now();
  const list = devices.data ?? [];
  return (
    <>
      <header className="st-ph">
        <div>
          <h1>{t('settings.nav.devices')}</h1>
          <p>{t('settings.devices.desc')}</p>
        </div>
      </header>
      {listed && cfg?.convexUrl ? <PairDevice url={cfg.convexUrl} devices={list} /> : null}
      <Server />
      <h2 className="st-h2">{t('settings.devices.account')}</h2>
      {cfg?.account ? (
        <div className="st-card">
          <div className="st-row">
            <div className="st-rt">
              <b>{who ? t('settings.devices.signedInAs', { account: who }) : t('settings.devices.signedIn')}</b>
              <span>{t('settings.devices.connects', { device: thisDevice() })}</span>
            </div>
            <div className="st-rc">
              <button className="btn" onClick={() => void signOutHere()}>
                {t('settings.devices.signOut')}
              </button>
            </div>
          </div>
        </div>
      ) : status.error ? (
        <div className="st-card">
          <div className="st-row">
            <div className="st-rt">
              <b>{t('settings.devices.unavailable')}</b>
              <span>{t('settings.devices.unavailable.desc')}</span>
            </div>
          </div>
        </div>
      ) : wait ? (
        <div className="st-card cw-card">
          <ClaimWaiting wait={wait} />
        </div>
      ) : (
        <div className="st-card" onKeyDown={(e) => e.key === 'Enter' && void signIn()}>
          <div className="st-row">
            <div className="st-rt">
              <b>{t(creating ? 'settings.devices.create' : 'settings.devices.signIn')}</b>
              <span>
                {creating
                  ? t(needsCode ? 'settings.devices.createWithCode' : 'settings.devices.createOpen')
                  : t('settings.devices.signInWithCode')}
              </span>
            </div>
          </div>
          {needsCode ? (
            <div className="st-row">
              <div className="st-rt">
                <b>{t('settings.devices.code')}</b>
                <span>{creating ? t('settings.devices.claimHint') : t('settings.devices.codeHint')}</span>
              </div>
              <div className="st-rc">
                <input className="st-in" value={code} spellCheck={false} autoCapitalize="characters" autoComplete="one-time-code" aria-label={t('settings.devices.code')} placeholder={creating ? t('settings.devices.claimPlaceholder') : 'XXXX-XXXX'} onChange={(e) => setCode(e.target.value)} />
              </div>
            </div>
          ) : null}
          {error ? <div className="st-err">{error}</div> : null}
          <div className="st-row st-act">
            <span className="st-note">{inElectron ? '' : t('settings.devices.needsDesktop')}</span>
            <button className="btn pri" disabled={busy || (needsCode && !code.trim()) || !inElectron} onClick={() => void signIn()}>
              {t(busy ? (creating ? 'settings.devices.creating' : 'settings.devices.signingIn') : creating ? 'settings.devices.createAccount' : 'settings.devices.signIn')}
            </button>
          </div>
        </div>
      )}
      {listed ? (
        <>
          <h2 className="st-h2">{t('settings.devices.signedInList')}</h2>
          <div className="st-card">
            {list.length ? (
              list.map((d) => (
                <div className="st-row" key={d.id}>
                  <div className="st-rt">
                    <b>
                      {d.name}
                      {d.current ? <em className="st-this">{thisDevice()}</em> : null}
                    </b>
                    <span>{deviceLine(d.signedInAt, d.activeAt, now)}</span>
                  </div>
                  <div className="st-rc">
                    <button className="btn" onClick={() => void (d.current ? signOutHere() : signOutDevice(d))}>
                      {t('settings.devices.signOut')}
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="st-row">
                <div className="st-rt">
                  <span>{devices.error ?? t('settings.devices.none')}</span>
                </div>
              </div>
            )}
            {list.length > 1 ? (
              <div className="st-row st-act">
                <span className="st-note">{t('settings.devices.lostNote')}</span>
                <button className="btn" onClick={() => void signOutOthers()}>
                  {t('settings.devices.signOutOthers')}
                </button>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
      {phones.data?.length ? (
        <>
          <h2 className="st-h2">{t('settings.devices.phones')}</h2>
          <div className="st-card">
            {phones.data.map((p) => (
              <div className="st-row" key={p.id}>
                <div className="st-rt">
                  <b>{p.name || t('settings.devices.phone')}</b>
                  <span>{phoneLine(p, now)}</span>
                </div>
                <div className="st-rc">
                  <button className="btn" onClick={() => void removePhone(p)}>
                    {t('settings.remove')}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="st-note">{t('settings.devices.phonesNote')}</p>
        </>
      ) : null}
    </>
  );
}
