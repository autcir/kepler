// First run's About you step, right after this device signs in: the owner's name and email, saved on the deployment
// (ownerDetails.ts) so account.me, the switcher and Settings › Profile have them on every device. Every yoji account
// signs in with a code, so nothing else ever asks for an email. It's recommended, and Skip leaves both as they are.
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { api } from '../../../convex/_generated/api';
import { initials, NAME_MAX } from '../../shared/profile';
import { useT } from '../../shared/i18n/react';
import { errorText } from './data';
import { Foot, Status } from './FirstRun';
import { useLive } from './layers/SettingsDevices';
import { emailProblem, saveOwner } from './ownerDetails';

export function AboutYou({ onNext }: { onNext: () => void }): ReactElement {
  const me = useLive(api.account.me, {}).data;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const edited = useRef(false);
  const t = useT();
  useEffect(() => {
    if (!me || edited.current) return;
    setName(me.name);
    setEmail(me.email ?? '');
  }, [me]);
  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    edited.current = true;
    set(e.target.value);
    setError(null);
  };
  const submit = async () => {
    if (busy) return;
    const why = emailProblem(email, true);
    if (why) return setError(why);
    if (!name.trim() && !email.trim()) return onNext();
    setBusy(true);
    try {
      await saveOwner({ name, email });
      onNext();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <form
      className="fr-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h1>{t('shell.fr.you.title')}</h1>
      <p className="fr-lead">{t('shell.fr.you.lead')}</p>
      <div className="fr-row2">
        <span className="fr-av face-init" aria-hidden="true">
          {initials(name)}
        </span>
        <label className="fr-field">
          <span>{t('settings.profile.name')}</span>
          <input className="set-in" autoFocus value={name} maxLength={NAME_MAX} autoComplete="name" placeholder={t('settings.profile.yourName')} onChange={edit(setName)} />
        </label>
      </div>
      <label className="fr-field">
        <span>
          {t('settings.profile.email')}
          <em>{t('shell.fr.you.recommended')}</em>
        </span>
        <input className={`set-in ${error ? 'bad' : ''}`} type="email" value={email} spellCheck={false} autoComplete="email" aria-invalid={!!error} placeholder={t('settings.profile.emailPlaceholder')} onChange={edit(setEmail)} />
      </label>
      {error ? <Status kind="bad">{error}</Status> : null}
      <Foot>
        <button type="button" className="btn" disabled={busy} onClick={onNext}>
          {t('shell.skip')}
        </button>
        <button className="btn pri" type="submit" disabled={busy}>
          {t('shell.continue')}
        </button>
      </Foot>
    </form>
  );
}
