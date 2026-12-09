// Settings › Chats, kept plain: the default chat model (what new chats and yoji Agent use, kept on the deployment so
// every device starts there), the providers you added, and a way to add one. Task drafts and Captain summaries run on
// the default model too. Then Web search: the Firecrawl key chats search the web on, and the switch for it.
import { useState, type ReactElement } from 'react';
import { agentModelSet, useWebSearch, webConnect, webDisconnect, webSetEnabled } from '../../../shared/agentClient';
import { useAgentModels } from '../AgentModelPicker';
import { ChatPicker, defaultPick } from '../AgentsBeta';
import { errorText, useAgentConn } from '../data';
import { I } from '../icons';
import { ago } from '../integrationsData';
import { ConfirmDisconnect } from './SettingsIntegrations';
import { Switch } from './Switch';
import { toast } from '../store';
import { AddProvider, ProviderList } from './SettingsModels';
import { useT } from '../../../shared/i18n/react';
import './SettingsAgent.css';

const fail = (e: unknown) => toast(errorText(e), false, 'error');

export function SettingsChats(): ReactElement {
  const m = useAgentModels(), conn = m.conn;
  const t = useT();
  return (
    <>
      <header className="st-ph">
        <div>
          <h1>{t('settings.nav.chats')}</h1>
          <p>{t('settings.chats.desc')}</p>
        </div>
      </header>
      <div className="st-card">
        <div className="st-row">
          <div className="st-rt">
            <b>{t('chats.defaultModel')}</b>
            <span>{m.note ?? t(m.built ? 'settings.chats.defaultUse' : 'settings.chats.addBelow')}</span>
          </div>
          <div className="st-rc">
            <ChatPicker caption={t('chats.defaultModel')} model={defaultPick(m.state)} onModel={(ref) => conn && void agentModelSet(conn, ref).catch(fail)} />
          </div>
        </div>
      </div>
      <ProviderList />
      <AddProvider />
      <WebSearchCard />
    </>
  );
}

/**
 * Web search for Chats: the Firecrawl key (checked with Firecrawl, then stored sealed by convex/webSearch.ts), and the
 * switch, on until turned off. Without a key of its own a deployment's FIRECRAWL_API_KEY serves, then the workspace's
 * own web search (provided, so no key field); without any, the card says chats can't search.
 */
export function WebSearchCard(): ReactElement {
  const conn = useAgentConn(), status = useWebSearch(conn);
  const t = useT();
  const [adding, setAdding] = useState(false), [key, setKey] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [doomed, setDoomed] = useState(false);
  const own = status?.firecrawl ?? null, ws = status?.workspace ?? null, has = !!own || !!status?.env || !!ws;
  const close = () => (setAdding(false), setKey(''), setError(null));
  const save = () => {
    if (!conn || !key.trim() || busy) return;
    setBusy(true);
    setError(null);
    void webConnect(conn, key)
      .then(() => (close(), toast(t('settings.connectedName', { name: 'Firecrawl' }), false, 'success')), (e: unknown) => setError(errorText(e)))
      .finally(() => setBusy(false));
  };
  return (
    <section className="st-card si-card" aria-label={t('settings.chats.web')}>
      <div className="si-head">
        <span className="si-logo">{I.search}</span>
        <div className="st-rt">
          <b>{t('settings.chats.web')}</b>
          <span>{t('settings.chats.webDesc')}</span>
        </div>
        <div className="st-rc">
          {status && has ? <Switch on={status.enabled} label={t('settings.chats.webSwitch')} disabled={!conn} onChange={(on) => conn && void webSetEnabled(conn, on).catch(fail)} /> : null}
        </div>
      </div>
      {adding ? (
        <div className="si-acct">
          <div className="si-arow si-key">
            <div className="si-at">
              <b>{t('settings.apiKey')}</b>
              <span className={error ? 'bad' : ''} role={error ? 'alert' : undefined}>{error ?? t('settings.chats.webChecked')}</span>
            </div>
            <input className="st-in" type="password" value={key} autoFocus spellCheck={false} aria-label={t('settings.chats.webKeyLabel')} placeholder="fc-…" onChange={(e) => (setKey(e.target.value), setError(null))} onKeyDown={(e) => (e.key === 'Enter' ? save() : e.key === 'Escape' ? close() : undefined)} />
            <div className="si-acts">
              <button className="btn ghost" disabled={busy} onClick={close}>{t('settings.cancel')}</button>
              <button className="btn pri" disabled={busy || !key.trim()} onClick={save}>{t(busy ? 'settings.checking' : 'settings.save')}</button>
            </div>
          </div>
        </div>
      ) : status ? (
        <div className="si-acct">
          <div className="si-arow">
            <i className={`si-dot ${status.on ? 'ok' : ''}`} />
            <div className="si-at">
              <b>Firecrawl</b>
              <span>{own ? t('settings.chats.webKey', { ago: ago(own.connectedAt, Date.now()) }) : status.env ? t('settings.chats.webEnv') : ws ? t(ws === 'on' ? 'settings.chats.webWorkspace' : 'settings.chats.webWorkspaceWaiting') : t('settings.chats.webNoKey')}</span>
            </div>
            <div className="si-acts">
              {own ? <button className="btn ghost" onClick={() => setAdding(true)}>{t('settings.replaceKey')}</button> : ws && !status.env ? null : <button className="btn pri" disabled={!conn} onClick={() => setAdding(true)}>{t('settings.chats.webAddKey')}</button>}
              {own ? <button className="btn ghost" onClick={() => setDoomed(true)}>{t('settings.disconnect')}</button> : null}
            </div>
          </div>
        </div>
      ) : null}
      {doomed && conn ? (
        <ConfirmDisconnect
          name="Firecrawl"
          text={t(status?.env ? 'settings.chats.webDisconnectEnv' : ws ? 'settings.chats.webDisconnectWorkspace' : 'settings.chats.webDisconnectOff')}
          onCancel={() => setDoomed(false)}
          onConfirm={() => {
            setDoomed(false);
            void webDisconnect(conn).then(() => toast(t('settings.disconnectedName', { name: 'Firecrawl' }), false, 'success'), fail);
          }}
        />
      ) : null}
    </section>
  );
}
