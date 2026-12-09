// First run: six steps on one centered card, from a fresh install to Tasks. Welcome; the server, checked before going on;
// the account, created on a new server and signed in to on one that has an owner; your name and email (AboutYou.tsx);
// then a first agent and the tools of your day. All three are optional. Enter continues and Esc goes back.
// setupGate's showsFirstRun decides when it shows, and
// finishing it turns on the getting-started checklist on Tasks (GettingStarted, below).
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import type { ServerCheck } from '../../shared/bridge';
import type { Provider } from '../../shared/integrations';
import { deploymentUrl } from '../../shared/accounts';
import { initials } from '../../shared/profile';
import { showsChecklist } from '../../shared/setupGate';
import { goPage, openQuick } from './actions';
import appIcon from './assets/app-icon.png';
import { setConfig, useConfig } from './config';
import { AboutYou } from './AboutYou';
import { ClaimWaiting, useSignIn } from './ClaimWait';
import { DeploySetup } from './DeploySetup';
import { useModel } from './data';
import { I } from './icons';
import { integrationError, useAgentConnections, useIntegrations, useIntegrationsSource } from './integrationsData';
import { PROVIDERS, ProviderGlyph } from './layers/SettingsIntegrations';
import { bridge } from './platform';
import { ProviderMark } from './ProviderMark';
import { CapyKeyHelp } from './layers/SettingsAgents';
import { openSettings, toast } from './store';
import { openTab } from './Tabs';
import { locale, type Key } from '../../shared/i18n';
import { useT } from '../../shared/i18n/react';
import { rich } from '../../shared/i18n/rich';

const STEPS: Key[] = ['shell.fr.welcome', 'settings.server', 'settings.group.account', 'shell.fr.you', 'shell.fr.firstAgent', 'shell.fr.yourDay'];

export function FirstRun(): ReactElement {
  const cfg = useConfig();
  const t = useT();
  const [step, setStep] = useState(() => (cfg?.welcome === 'flow' && cfg.convexUrl ? (cfg.account ? 3 : 1) : 0));
  const [server, setServer] = useState<ServerCheck | null>(null);
  const go = (next: number) => {
    if (next === 1 && cfg?.welcome !== 'flow') void bridge.saveConfig({ welcome: 'flow' }).then(setConfig);
    setStep(next);
  };
  const finish = async () => {
    setConfig(await bridge.saveConfig({ welcome: 'checklist' }));
    openTab({ kind: 'tasks' });
  };
  const back = step === 1 || step === 2 || step === 5 ? () => setStep(step - 1) : undefined;
  const keys = useRef({ step, back, go, finish });
  keys.current = { step, back, go, finish };
  // On the document, and added before the app's own shortcuts (keyboard.ts, installed by App after this mounts), so
  // Enter and Esc work wherever focus is and no app shortcut runs behind this screen. Fields and buttons keep Enter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.defaultPrevented || e.isComposing) return;
      const now = keys.current;
      if (e.key === 'Escape' && now.back) {
        e.preventDefault();
        now.back();
      } else if (e.key === 'Enter' && now.step >= 4 && !(e.target instanceof Element && e.target.closest('input, button, textarea, a'))) {
        e.preventDefault();
        if (now.step === 4) now.go(5);
        else void now.finish();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="setup fr">
      <div className="side-top setup-drag" />
      <div className="pop fr-card" role="group" aria-label={t(STEPS[step])}>
        <div className="fr-steps" aria-label={t('shell.fr.stepOf', { n: step + 1, total: STEPS.length })}>
          {STEPS.map((s, i) => (
            <i key={s} className={i < step ? 'done' : i === step ? 'on' : ''} />
          ))}
          <span>{step ? t('shell.fr.nOf', { n: step + 1, total: STEPS.length }) : ''}</span>
        </div>
        {step === 0 ? (
          <>
            <div className="fr-hero">
              <img className="fr-icon" src={appIcon} alt="" />
              <h1>{t('shell.fr.title')}</h1>
              <p className="fr-lead">{t('shell.fr.lead')}</p>
            </div>
            <div className="fr-foot center">
              <button type="button" className="btn pri" autoFocus onClick={() => go(1)}>
                {t('shell.fr.start')}
              </button>
            </div>
          </>
        ) : step === 1 || !server?.ok ? (
          <Server check={server} onCheck={setServer} onNext={() => go(2)} onSignedIn={() => go(3)} back={back} />
        ) : step === 2 ? (
          <Account server={server} onNext={() => go(3)} back={back} />
        ) : step === 3 ? (
          <AboutYou onNext={() => go(4)} />
        ) : step === 4 ? (
          <FirstAgent onNext={() => go(5)} />
        ) : (
          <YourDay back={back} onFinish={() => void finish()} />
        )}
      </div>
    </div>
  );
}

export function Foot({ back, children }: { back?: () => void; children: ReactNode }): ReactElement {
  const t = useT();
  return (
    <div className="fr-foot">
      {back ? (
        <button type="button" className="btn ghost" onClick={back}>
          {t('shell.back')}
        </button>
      ) : null}
      <span className="sp" />
      {children}
    </div>
  );
}

/** A status line under a field: working, fine or why not, with `commands` set as code. */
export function Status({ kind, children }: { kind: 'busy' | 'ok' | 'bad'; children: string }): ReactElement {
  return (
    <div className={`fr-status ${kind}`} role={kind === 'bad' ? 'alert' : 'status'}>
      {kind === 'busy' ? <span className="fr-spin" aria-hidden="true" /> : <i />}
      <span>{children.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</span>
    </div>
  );
}

function Server({ check, onCheck, onNext, onSignedIn, back }: { check: ServerCheck | null; onCheck: (c: ServerCheck | null) => void; onNext: () => void; onSignedIn: () => void; back?: () => void }): ReactElement {
  const cfg = useConfig();
  const [url, setUrl] = useState(() => (check?.ok ? check.url : cfg?.convexUrl || (import.meta.env.DEV && (import.meta.env.VITE_CONVEX_URL as string | undefined)) || ''));
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const t = useT();
  const submit = async () => {
    if (busy || !url.trim()) return;
    if (check?.ok) return onNext();
    setBusy(true);
    onCheck(await bridge.checkServer(url));
    setBusy(false);
  };
  const setup = !busy && check && !check.ok && check.noYoji;
  const signedIn = async () => {
    onCheck(await bridge.checkServer(url));
    setConfig(await bridge.getConfig());
    onSignedIn();
  };
  return (
    <form
      className="fr-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h1>{t('shell.fr.server.title')}</h1>
      <p className="fr-lead">{t('shell.fr.server.lead')}</p>
      <label className="fr-field">
        <span>
          {t('shell.fr.server.url')}
          <button type="button" className="fr-link" aria-expanded={help} onClick={() => setHelp(!help)}>
            {t('shell.fr.server.how')}
          </button>
        </span>
        <input
          className={`set-in ${check && !check.ok ? 'bad' : ''}`}
          autoFocus
          value={url}
          spellCheck={false}
          placeholder="https://your-deployment.convex.cloud"
          onChange={(e) => {
            setUrl(e.target.value);
            onCheck(null);
          }}
        />
      </label>
      {help ? (
        <div className="fr-help">
          <span>{t('shell.fr.server.get')}</span>
          <span>{t('shell.fr.server.selfHost')}</span>
        </div>
      ) : null}
      {busy ? <Status kind="busy">{t('shell.fr.server.checking')}</Status> : check?.ok ? <Status kind="ok">{t(check.hasOwner ? 'shell.fr.server.connectedOwned' : 'shell.fr.server.connected', { host: new URL(check.url).host })}</Status> : check ? <Status kind="bad">{check.error}</Status> : null}
      {setup ? (
        <DeploySetup
          url={deploymentUrl(url)}
          onSignedIn={() => void signedIn()}
          onFound={(c) => {
            onCheck(c);
            onNext();
          }}
        />
      ) : null}
      <Foot back={back}>
        {setup ? null : (
          <button className="btn pri" type="submit" disabled={busy || !url.trim()}>
            {check?.ok ? t('shell.continue') : busy ? t('shell.checking') : t('shell.connect')}
          </button>
        )}
      </Foot>
    </form>
  );
}

function Account({ server, onNext, back }: { server: Extract<ServerCheck, { ok: true }>; onNext: () => void; back?: () => void }): ReactElement {
  const owned = server.hasOwner;
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { wait, run } = useSignIn();
  const t = useT();
  const ready = !!code.trim() || (!owned && !server.claimNeedsCode);
  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const why = await run(() => bridge.signIn({ url: server.url, code, ...(owned || !name.trim() ? {} : { name }) }));
    setBusy(false);
    if (why !== null) return setError(why || null);
    setConfig(await bridge.getConfig());
    onNext();
  };
  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setError(null);
  };
  if (wait) {
    return (
      <div className="fr-form">
        <ClaimWaiting wait={wait} />
      </div>
    );
  }
  return (
    <form
      className="fr-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h1>{owned ? t('settings.devices.signIn') : t('settings.devices.create')}</h1>
      <p className="fr-lead">{owned ? t('shell.fr.account.owned') : t('shell.fr.account.new')}</p>
      {owned ? null : (
        <div className="fr-row2">
          <span className="fr-av face-init" aria-hidden="true">
            {initials(name)}
          </span>
          <label className="fr-field">
            <span>
              {t('settings.profile.name')}
              <em>{t('shell.optional')}</em>
            </span>
            <input className="set-in" autoFocus value={name} autoComplete="name" placeholder={t('settings.profile.yourName')} onChange={edit(setName)} />
          </label>
        </div>
      )}
      {owned || server.claimNeedsCode ? (
        <label className="fr-field">
          <span>
            {t('settings.devices.code')}
            <em>{owned ? t('shell.fr.account.codeOwned') : t('shell.fr.account.claim')}</em>
          </span>
          <input className={`set-in ${error ? 'bad' : ''}`} autoFocus={owned} value={code} spellCheck={false} autoCapitalize="characters" autoComplete="one-time-code" placeholder={owned ? 'XXXX-XXXX' : t('shell.fr.account.claim')} onChange={edit(setCode)} />
        </label>
      ) : null}
      {error ? <Status kind="bad">{error}</Status> : null}
      <Foot back={back}>
        <button className="btn pri" type="submit" disabled={!ready || busy}>
          {busy ? (owned ? t('settings.devices.signingIn') : t('settings.devices.creating')) : owned ? t('settings.devices.signIn') : t('settings.devices.createAccount')}
        </button>
      </Foot>
    </form>
  );
}

function Connected({ label }: { label?: string }): ReactElement {
  const t = useT();
  return (
    <span className="fr-ok">
      <i />
      {label ?? t('settings.connection.connected')}
    </span>
  );
}

export function FirstAgent({ onNext }: { onNext: () => void }): ReactElement {
  const connections = useAgentConnections(), source = useIntegrationsSource();
  const [open, setOpen] = useState(false);
  const capy = connections?.find((c) => c.kind === 'capy');
  const t = useT();
  return (
    <>
      <h1>{t('shell.fr.agent.title')}</h1>
      <p className="fr-lead">{t('shell.fr.agent.lead')}</p>
      <div className="fr-list">
        <div className="fr-item">
          <div className="fr-ih">
            <span className="si-logo">
              <ProviderMark provider="capy" size={20} />
            </span>
            <div className="st-rt">
              <b>Capy</b>
              <span>{t('shell.fr.agent.capy')}</span>
            </div>
            <div className="st-rc">
              {capy ? (
                <Connected />
              ) : (
                <button type="button" className="btn" aria-expanded={open} disabled={!source} onClick={() => setOpen(!open)}>
                  {open ? t('settings.cancel') : t('shell.connect')}
                </button>
              )}
            </div>
          </div>
          {open && !capy ? <CapyKeyForm onDone={() => setOpen(false)} /> : null}
        </div>
      </div>
      <Foot>
        {connections?.length ? (
          <button type="button" className="btn pri" autoFocus onClick={onNext}>
            {t('shell.continue')}
          </button>
        ) : (
          <button type="button" className="btn" autoFocus onClick={onNext}>
            {t('shell.skip')}
          </button>
        )}
      </Foot>
    </>
  );
}

/** A Capy API key; the server checks it with Capy before the row turns green. */
function CapyKeyForm({ onDone }: { onDone: () => void }): ReactElement {
  const source = useIntegrationsSource();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = !!key.trim();
  const t = useT();
  const connect = () => {
    if (!source || busy || !ready) return;
    setBusy(true);
    setError(null);
    source.connectCapy(key).then(onDone, (e: unknown) => {
      setBusy(false);
      setError(integrationError(e));
    });
  };
  return (
    <div
      className="fr-ib"
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return;
        e.preventDefault();
        connect();
      }}
    >
      <div className="row2">
        <input
          className="st-in"
          autoFocus
          type="password"
          value={key}
          spellCheck={false}
          autoComplete="off"
          aria-label={t('shell.fr.agent.key')}
          placeholder={t('shell.fr.agent.paste')}
          onChange={(e) => {
            setKey(e.target.value);
            setError(null);
          }}
        />
        <button type="button" className="btn pri" disabled={!source || busy || !ready} onClick={connect}>
          {busy ? t('shell.checking') : t('shell.connect')}
        </button>
      </div>
      <CapyKeyHelp />
      {error ? <div className="err" role="alert">{error}</div> : <div className="note">{t('shell.fr.agent.note')}</div>}
    </div>
  );
}

const DAY: { id: Provider; line: Key }[] = [
  { id: 'google', line: 'shell.fr.day.google' },
  { id: 'slack', line: 'shell.fr.day.slack' },
  { id: 'asana', line: 'shell.fr.day.asana' },
];

function YourDay({ back, onFinish }: { back?: () => void; onFinish: () => void }): ReactElement {
  const { providers, connections, ready, source } = useIntegrations();
  const [pending, setPending] = useState<Provider | null>(null);
  const [help, setHelp] = useState<Provider | null>(null);
  const [error, setError] = useState<{ id: Provider; text: string } | null>(null);
  const t = useT();
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setPending(null), 20000);
    return () => clearTimeout(timer);
  }, [pending]);
  const connect = (provider: Provider) => {
    if (!source) return;
    setPending(provider);
    setError(null);
    source.startConnect(provider).catch((e: unknown) => {
      setPending(null);
      setError({ id: provider, text: integrationError(e) });
    });
  };
  const linked = connections.filter((c) => DAY.some((d) => d.id === c.provider));
  return (
    <>
      <h1>{t('shell.fr.day.title')}</h1>
      <p className="fr-lead">{t('shell.fr.day.lead')}</p>
      <div className="fr-list">
        {DAY.map((d) => {
          const p = PROVIDERS.find((x) => x.id === d.id)!, mine = linked.find((c) => c.provider === d.id);
          const configured = providers.find((x) => x.provider === d.id)?.configured ?? false;
          return (
            <div key={d.id} className="fr-item">
              <div className="fr-ih">
                <span className="si-logo">
                  <ProviderGlyph provider={d.id} size={20} />
                </span>
                <div className="st-rt">
                  <b>{p.name}</b>
                  <span>{!ready || configured || mine ? t(d.line) : t('shell.fr.day.needsSetup')}</span>
                </div>
                <div className="st-rc">
                  {mine ? (
                    <Connected label={mine.label} />
                  ) : !ready ? null : pending === d.id ? (
                    <span className="fr-ok">
                      <span className="fr-spin" aria-hidden="true" />
                      {t('shell.fr.day.browser')}
                    </span>
                  ) : configured ? (
                    <button type="button" className="btn" disabled={!source} onClick={() => connect(d.id)}>
                      {t('shell.connect')}
                    </button>
                  ) : (
                    <button type="button" className="btn ghost" aria-expanded={help === d.id} onClick={() => setHelp(help === d.id ? null : d.id)}>
                      {t('shell.fr.day.how')}
                    </button>
                  )}
                </div>
              </div>
              {error?.id === d.id ? (
                <div className="fr-ib err" role="alert">
                  {error.text}
                </div>
              ) : help === d.id && !configured && !mine ? (
                <div className="fr-ib note">
                  {rich(t('shell.fr.day.vars'), { vars: new Intl.ListFormat(locale(), { type: 'conjunction' }).formatToParts(p.vars).map((part, i) => (part.type === 'element' ? <code key={i}>{part.value}</code> : part.value)) })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <Foot back={back}>
        {linked.length ? (
          <button type="button" className="btn pri" autoFocus onClick={onFinish}>
            {t('shell.finish')}
          </button>
        ) : (
          <button type="button" className="btn" autoFocus onClick={onFinish}>
            {t('shell.skip')}
          </button>
        )}
      </Foot>
    </>
  );
}

/**
 * Get started, on Tasks after first run: add a task, plan a session, connect an agent. It goes for good once all three
 * are done or you dismiss it, and never shows on a Mac that didn't go through the flow (setupGate's showsChecklist).
 */
export function GettingStarted(): ReactElement | null {
  const cfg = useConfig(), m = useModel(), agents = useAgentConnections();
  const shown = showsChecklist(cfg);
  const t = useT();
  const items = [
    { label: t('shell.gs.addTask'), done: m.tasks.length > 0, hint: <kbd>N</kbd>, run: () => openQuick() },
    { label: t('shell.gs.plan'), done: m.sessions.length > 0, hint: <kbd>C</kbd>, run: () => goPage('cal') },
    { label: t('shell.gs.agent'), done: !!agents?.length, hint: <span className="k">{t('settings.title')}</span>, run: () => openSettings('agents') },
  ];
  const done = items.filter((i) => i.done).length;
  const all = !!agents && done === items.length;
  useEffect(() => {
    if (shown && all) void bridge.saveConfig({ welcome: 'done' }).then(setConfig);
  }, [shown, all]);
  if (!shown || !agents || all) return null;
  return (
    <div className="cl" role="group" aria-label={t('shell.gs.title')}>
      <div className="cl-h">
        {t('shell.gs.title')} <span className="n">{t('shell.fr.nOf', { n: done, total: items.length })}</span>
        <button
          type="button"
          className="ib"
          aria-label={t('shell.dismiss')}
          title={t('shell.dismiss')}
          onClick={() => {
            void bridge.saveConfig({ welcome: 'done' }).then(setConfig);
            toast(t('shell.gs.hidden'));
          }}
        >
          {I.x}
        </button>
      </div>
      {items.map((i) => (
        <button key={i.label} type="button" className={`cl-r ${i.done ? 'done' : ''}`} onClick={i.run}>
          <span className="c" />
          <span className="t">{i.label}</span>
          {i.hint}
        </button>
      ))}
    </div>
  );
}
