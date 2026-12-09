// Settings › Profile: you (photo, name and your email, which labels the account; signing in takes a code) and the workspace this window is in, with its
// name, which the sidebar's profile button shows, and this Mac's accounts to switch between, add and sign out of.
import { useRef, useState, type ReactElement } from 'react';
import { accountLabel } from '../../../shared/accounts';
import { NAME_MAX, PHOTO_SIZE, type ProfileField } from '../../../shared/profile';
import { AccountFace, accountLine, askAddAccount, askSignOut, switchTo } from '../accounts';
import { useConfig } from '../config';
import { errorText } from '../data';
import { emailProblem, saveOwner } from '../ownerDetails';
import { setProfile } from '../integrationsData';
import { accountChord, inElectron, onThis } from '../platform';
import { ProfileFace } from '../ProfileFace';
import { setUI, toast, useUI } from '../store';
import { useT } from '../../../shared/i18n/react';

/** A square crop of the chosen picture at PHOTO_SIZE, as a JPEG data URL small enough for a prefs row. */
async function photoData(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height), canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_SIZE;
  canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  img.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

function Row({ title, desc, children }: { title: string; desc?: string; children?: ReactElement }): ReactElement {
  return (
    <div className="st-row">
      <div className="st-rt">
        <b>{title}</b>
        {desc ? <span>{desc}</span> : null}
      </div>
      <div className="st-rc">{children}</div>
    </div>
  );
}

/**
 * The owner's email, or "No email" and Add email: an account made with a code (the claim code, pairing, or setting yoji
 * up with a deploy key) has none until its owner gives one, here or in first run's About you step. It's saved on the
 * deployment, and account.me brings it back to every device's switcher.
 */
export function EmailRow({ email, onSave }: { email: string | null; onSave: (email: string) => Promise<void> }): ReactElement {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const edit = (next: string | null) => {
    setDraft(next);
    setError(null);
  };
  const save = async () => {
    const why = emailProblem(draft ?? '', false);
    if (why) return setError(why);
    setBusy(true);
    try {
      await onSave(draft!.trim());
      edit(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="st-row">
      <div className="st-rt">
        <b>{t('settings.profile.email')}</b>
        {error ? <span className="st-err" role="alert">{error}</span> : <span>{t('settings.profile.email.desc')}</span>}
      </div>
      <div className="st-rc">
        {draft !== null ? (
          <div className="st-photo">
            <input
              className={`st-in ${error ? 'bad' : ''}`}
              type="email"
              autoFocus
              value={draft}
              spellCheck={false}
              autoComplete="email"
              aria-label={t('settings.profile.email')}
              aria-invalid={!!error}
              placeholder={t('settings.profile.emailPlaceholder')}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={(e) => (e.key === 'Enter' ? void save() : e.key === 'Escape' ? edit(null) : undefined)}
            />
            <button className="btn" disabled={busy} onClick={() => void save()}>
              {t('settings.save')}
            </button>
            <button className="btn ghost" disabled={busy} onClick={() => edit(null)}>
              {t('settings.cancel')}
            </button>
          </div>
        ) : (
          <div className="st-photo">
            {email ? <span className="st-email">{email}</span> : <span className="st-email st-none">{t('settings.profile.noEmail')}</span>}
            <button className="btn" onClick={() => edit(email ?? '')}>
              {t(email ? 'settings.profile.change' : 'settings.profile.addEmail')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const saveEmail = (email: string): Promise<void> => saveOwner({ email });

export function SettingsProfile(): ReactElement {
  const { profile } = useUI();
  const cfg = useConfig();
  const t = useT();
  const pick = useRef<HTMLInputElement>(null);
  const list = cfg?.accounts.list ?? [];
  const active = list.find((a) => a.id === cfg?.accounts.active);
  const field = (key: ProfileField, label: string, placeholder: string) => (
    <input
      className="st-in"
      value={profile[key]}
      spellCheck={false}
      maxLength={NAME_MAX}
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => setUI({ profile: { ...profile, [key]: e.target.value } })}
      onBlur={(e) => setProfile(key, e.target.value.trim())}
    />
  );
  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      setProfile('photo', await photoData(file));
    } catch {
      toast(t('settings.profile.badPhoto'), false, 'error');
    }
  };
  return (
    <>
      <header className="st-ph">
        <div>
          <h1>{t('settings.nav.profile')}</h1>
          <p>{t('settings.profile.desc')}</p>
        </div>
      </header>
      <div className="st-card">
        <Row title={t('settings.profile.photo')} desc={t('settings.profile.photo.desc')}>
          <div className="st-photo">
            <ProfileFace className="st-face" />
            <button className="btn" onClick={() => pick.current?.click()}>
              {t(profile.photo ? 'settings.profile.change' : 'settings.profile.choose')}
            </button>
            {profile.photo ? (
              <button className="btn ghost" onClick={() => setProfile('photo', '')}>
                {t('settings.remove')}
              </button>
            ) : null}
            <input ref={pick} type="file" accept="image/png,image/jpeg,image/webp,image/heic" hidden aria-label={t('settings.profile.photo')} onChange={(e) => void choosePhoto(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
          </div>
        </Row>
        <Row title={t('settings.profile.name')} desc={t('settings.profile.name.desc')}>
          {field('name', t('settings.profile.name'), t('settings.profile.yourName'))}
        </Row>
        <EmailRow email={active?.email ?? null} onSave={saveEmail} />
      </div>
      <h2 className="st-h2">{t('settings.profile.workspace')}</h2>
      <div className="st-card">
        <Row title={t('settings.profile.workspaceName')} desc={t('settings.profile.workspaceName.desc')}>
          {field('title', t('settings.profile.workspaceName'), active?.email || t('settings.profile.workspaceName'))}
        </Row>
      </div>
      {inElectron && list.length ? (
        <>
          <h2 className="st-h2">{t(onThis('settings.profile.accountsMac', 'settings.profile.accountsPc', 'settings.profile.accountsComputer'))}</h2>
          <div className="st-card">
            {list.map((a, i) => (
              <div className="st-row" key={a.id}>
                <div className="acct-st">
                  <AccountFace account={a} className="acct-face-l" />
                  <div className="st-rt">
                    <b>
                      {accountLabel(a)}
                      {a.id === cfg?.accounts.active ? <em className="st-this">{t('settings.profile.inUse')}</em> : null}
                    </b>
                    <span>
                      {accountLine(a, list)}
                      {i < 9 && list.length > 1 ? ` · ${accountChord(i + 1)}` : ''}
                    </span>
                  </div>
                </div>
                <div className="st-rc">
                  {a.id === cfg?.accounts.active ? null : (
                    <button className="btn" onClick={() => void switchTo(a.id)}>
                      {t('settings.profile.switch')}
                    </button>
                  )}
                  <button className="btn" onClick={() => askSignOut(a.id)}>
                    {t('settings.profile.signOut')}
                  </button>
                </div>
              </div>
            ))}
            <div className="st-row st-act">
              <span className="st-note">{t(onThis('settings.profile.accountsNote', 'settings.profile.accountsNotePc', 'settings.profile.accountsNoteComputer'))}</span>
              <button className="btn" onClick={askAddAccount}>
                {t('settings.profile.addAccount')}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
