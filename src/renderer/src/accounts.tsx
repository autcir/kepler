// This Mac's accounts as a window sees them: the faces in the switcher, the switch with its overlay, Add account and the
// sign-out confirm. Main owns the list and the sign-ins (main/accounts.ts). A switch closes every window and opens them
// again on the next account's own storage, so the overlay covers the old window until it closes and the new one until
// its account has loaded.
import { useEffect, useRef, useSyncExternalStore, type ReactElement } from 'react';
import { accountLabel, deploymentName, removeAccount, type Account } from '../../shared/accounts';
import { initials } from '../../shared/profile';
import { getConfig, setConfig, useConfig } from './config';
import { settled, useConn } from './data';
import { bridge, thisDevice } from './platform';
import { t } from '../../shared/i18n';
import { useT } from '../../shared/i18n/react';
import { rich } from '../../shared/i18n/rich';
import { ServerForm, type ServerInput } from './Setup';
import { toast, useUI } from './store';
import './accounts.css';

type Dialog = { kind: 'add' } | { kind: 'signOut'; id: string } | { kind: 'unsent'; id: string };
let state: { switching: Account | null; dialog: Dialog | null } = { switching: null, dialog: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const useAccountsUI = () => useSyncExternalStore(subscribe, () => state);

const accounts = () => getConfig()?.accounts ?? { active: null, list: [] };
const find = (id: string) => accounts().list.find((a) => a.id === id);

/**
 * What the line under an account's label says: its email, unless that is the label already, and its deployment only
 * when the email can't tell it apart, because it has none or another account here shares it.
 */
export function accountParts(a: Account, list: readonly Account[] = accounts().list): { email: string | null; deployment: string | null } {
  const label = accountLabel(a), deployment = deploymentName(a.url);
  const shared = !a.email || list.some((b) => b.id !== a.id && b.email === a.email);
  return { email: a.email === label ? null : a.email, deployment: shared && deployment !== label ? deployment : null };
}

export const accountLine = (a: Account, list?: readonly Account[]): string => {
  const { email, deployment } = accountParts(a, list);
  return [email, deployment].filter(Boolean).join(' · ');
};

/** The line under an account's label, where the deployment gives way before the email does. */
export function AccountLine({ account, list }: { account: Account; list?: readonly Account[] }): ReactElement | null {
  const { email, deployment } = accountParts(account, list);
  if (!email && !deployment) return null;
  return (
    <span className="acct-line">
      {email ? <span className="acct-email">{email}</span> : null}
      {deployment ? <span className="acct-dep">{email ? `· ${deployment}` : deployment}</span> : null}
    </span>
  );
}

/**
 * The workspace this window is in, for the sidebar's profile button: the account's name (the shared workspace name
 * pref, live), else the switcher's name for it (its email, else its deployment), else "yoji".
 */
export function useWorkspaceName(): string {
  const { profile } = useUI();
  const cfg = useConfig();
  const active = cfg?.accounts.list.find((a) => a.id === cfg.accounts.active);
  return profile.title.trim() || (active ? accountLabel(active) : cfg?.account) || 'yoji';
}

/** Each account keeps one colour, so its face reads the same in the menu, the overlay and the toast. */
const hue = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;

/** An account's face: your profile photo on the active account, otherwise the label's initials on the account's colour. */
export function AccountFace({ account, className }: { account: Account; className: string }): ReactElement {
  const { profile } = useUI();
  const active = useConfig()?.accounts.active === account.id;
  if (active && profile.photo) return <img className={`acct-face ${className}`} src={profile.photo} alt="" draggable={false} />;
  return (
    <span className={`acct-face face-init ${className}`} style={{ background: `oklch(62% .17 ${hue(account.id)})` }} aria-hidden="true">
      {initials(accountLabel(account))}
    </span>
  );
}

/**
 * Switches this Mac to another account. Changes still on their way to the current deployment get five seconds to land;
 * past that, yoji asks before dropping them.
 */
export async function switchTo(id: string, force = false): Promise<void> {
  const next = find(id);
  if (!next || state.switching || accounts().active === id) return;
  set({ switching: next, dialog: null });
  if (!force && !(await settled(5000))) return set({ switching: null, dialog: { kind: 'unsent', id } });
  await bridge.switchAccount(id);
  set({ switching: null });
}

/** The account ⌃1–⌃9 picks, in the order the switcher lists them. With one account the keys stay the tabs'. */
export const accountAt = (n: number): Account | undefined => (accounts().list.length > 1 ? accounts().list[n - 1] : undefined);

export const askAddAccount = (): void => set({ dialog: { kind: 'add' } });
export const askSignOut = (id: string): void => set({ dialog: { kind: 'signOut', id } });

const close = () => set({ dialog: null });

function AddAccount(): ReactElement {
  const t = useT();
  return (
    <ServerForm
      head={<h2 className="acct-h">{t('shell.acct.addTitle')}</h2>}
      intro={t('shell.acct.addIntro')}
      initial={{ url: '' }}
      submit={(input: ServerInput) => bridge.addAccount(input)}
      done={close}
      onCancel={close}
    />
  );
}

/** What signing out leaves: the account the Mac moves to, if it was the active one. */
export function signOutCopy(s: { active: string | null; list: Account[] }, id: string): string {
  const rest = removeAccount(s, id);
  const next = s.active === id ? rest.list.find((a) => a.id === rest.active) : undefined;
  const device = thisDevice();
  if (s.active !== id) return t('shell.acct.signOutBody', { device });
  return next ? t('shell.acct.signOutSwitch', { name: accountLabel(next), device }) : t('shell.acct.signOutBack', { device });
}

function SignOut({ account }: { account: Account }): ReactElement {
  const ok = useRef<HTMLButtonElement>(null);
  const t = useT();
  useEffect(() => ok.current?.focus(), []);
  const go = async () => {
    const s = accounts();
    close();
    if (s.active === account.id) {
      const rest = removeAccount(s, account.id);
      set({ switching: rest.list.find((a) => a.id === rest.active) ?? null });
    }
    await bridge.signOutAccount(account.id);
    set({ switching: null });
    setConfig(await bridge.getConfig());
    toast(rich(t('shell.acct.signedOutOf'), { name: <b>{accountLabel(account)}</b> }), false, 'success');
  };
  return (
    <div className="pop acct-dialog" role="alertdialog" aria-label={t('settings.signOutOf', { name: accountLabel(account) })}>
      <div className="acct-who">
        <AccountFace account={account} className="acct-face-l" />
        <div>
          <h2 className="acct-h">{t('settings.signOutOf.title', { name: accountLabel(account) })}</h2>
          <span>{accountLine(account)}</span>
        </div>
      </div>
      <p className="acct-p">{signOutCopy(accounts(), account.id)}</p>
      <div className="acct-f">
        <button className="btn ghost" onClick={close}>
          {t('settings.cancel')}
        </button>
        <button ref={ok} className="btn acct-danger" onClick={() => void go()}>
          {t('settings.profile.signOut')}
        </button>
      </div>
    </div>
  );
}

function Unsent({ account }: { account: Account }): ReactElement {
  const ok = useRef<HTMLButtonElement>(null);
  const t = useT();
  useEffect(() => ok.current?.focus(), []);
  return (
    <div className="pop acct-dialog" role="alertdialog" aria-label={t('shell.acct.saving')}>
      <h2 className="acct-h">{t('shell.acct.unsentTitle')}</h2>
      <p className="acct-p">{t('shell.acct.unsentBody', { name: accountLabel(account) })}</p>
      <div className="acct-f">
        <button ref={ok} className="btn ghost" onClick={close}>
          {t('shell.acct.stay')}
        </button>
        <button className="btn acct-danger" onClick={() => void switchTo(account.id, true)}>
          {t('shell.acct.switchAnyway')}
        </button>
      </div>
    </div>
  );
}

function Switching({ account }: { account: Account }): ReactElement {
  const t = useT();
  return (
    <div className="acct-switching" role="status" aria-live="polite">
      <AccountFace account={account} className="acct-face-xl" />
      <b>{t('shell.acct.switching', { name: accountLabel(account) })}</b>
      <span>{accountLine(account)}</span>
      <i className="acct-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </i>
    </div>
  );
}

/** A window opened by a switch says so once its account has loaded, and only once. */
const SWITCH_SHOWN = 'yoji.switchShown';
const SWITCH_FRESH_MS = 30_000;

/** The switch overlay, the account dialogs and the "Signed in as" toast, for the main window. */
export function AccountLayer(): ReactElement | null {
  const { switching, dialog } = useAccountsUI();
  const cfg = useConfig(), conn = useConn();
  const t = useT();
  const switchedAt = cfg?.switchedAt ?? 0;
  const arriving = switchedAt > 0 && Date.now() - switchedAt < SWITCH_FRESH_MS && sessionStorage.getItem(SWITCH_SHOWN) !== String(switchedAt);
  const active = cfg?.accounts.list.find((a) => a.id === cfg.accounts.active) ?? null;
  useEffect(() => {
    if (!arriving || !conn.ready || !active) return;
    sessionStorage.setItem(SWITCH_SHOWN, String(switchedAt));
    toast(
      <span className="acct-toast">
        <AccountFace account={active} className="acct-face-s" />
        {rich(t('settings.devices.signedInAs'), { account: <b>{accountLabel(active)}</b> })}
      </span>,
      false,
      'info',
    );
  }, [arriving, conn.ready, active, switchedAt]);
  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [dialog]);

  const shown = switching ?? (arriving && !conn.ready && !conn.error ? active : null);
  if (shown) return <Switching account={shown} />;
  if (!dialog) return null;
  const target = dialog.kind === 'add' ? null : find(dialog.id);
  const body = dialog.kind === 'add' ? <AddAccount /> : !target ? null : dialog.kind === 'signOut' ? <SignOut account={target} /> : <Unsent account={target} />;
  if (!body) return null;
  return (
    <div className="acct-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      {body}
    </div>
  );
}
