// Settings › Chats' providers: the ones you added, each with Remove, and a short form to add one. A key is checked by
// listing its models and connected on the model it suggests, then stored encrypted on the deployment
// (convex/models.ts); the default chat model picker lists every model a provider offers.
import { useState, type ReactElement } from 'react';
import { modelCheck, modelConnect, modelRemove, useModelStatus, type AgentConn, type ModelKind, type ModelStatus } from '../../../shared/agentClient';
import { errorText, useAgentConn } from '../data';
import { toast } from '../store';
import { ConfirmDisconnect } from './SettingsIntegrations';
import { useT } from '../../../shared/i18n/react';
import './SettingsModels.css';

const KINDS: { id: ModelKind; label?: string; key?: string }[] = [
  { id: 'anthropic', label: 'Anthropic', key: 'sk-ant-…' },
  { id: 'openai', label: 'OpenAI', key: 'sk-…' },
  { id: 'openaiCompatible' },
];

const fail = (e: unknown) => toast(errorText(e), false, 'error');

type Provider = ModelStatus['providers'][number];

/** The providers you added, each with Remove; nothing until there is one. */
export function ProviderList(): ReactElement | null {
  const conn = useAgentConn(), status = useModelStatus(conn);
  const t = useT();
  if (!conn || !status?.providers.length) return null;
  return (
    <>
      <h2 className="st-h2">{t('settings.chats.providers')}</h2>
      <div className="st-card sm-list">
        {status.providers.map((p) => <ProviderRow key={p._id} p={p} conn={conn} />)}
      </div>
    </>
  );
}

function ProviderRow({ p, conn }: { p: Provider; conn: AgentConn }): ReactElement {
  const [asking, setAsking] = useState(false);
  const t = useT();
  return (
    <div className="st-row">
      <div className="st-rt">
        <b>{p.name}</b>
      </div>
      <div className="st-rc">
        <button className="btn" onClick={() => setAsking(true)}>{t('settings.remove')}</button>
      </div>
      {asking ? (
        <ConfirmDisconnect
          name={p.name}
          text={t('settings.models.removeText')}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            void modelRemove(conn, p._id).then(() => toast(t('settings.models.removed', { name: p.name }), false, 'success'), fail);
          }}
        />
      ) : null}
    </div>
  );
}

/** Add a provider: pick one, paste its key (and the address, for your own server), Add. */
export function AddProvider(): ReactElement | null {
  const conn = useAgentConn();
  const [kind, setKind] = useState<ModelKind>('anthropic');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [ask, setAsk] = useState(false);
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const t = useT();
  if (!conn) return null;
  const other = kind === 'openaiCompatible';
  const label = (k: (typeof KINDS)[number]) => k.label ?? t('settings.models.other');
  const picked = KINDS.find((k) => k.id === kind)!;
  const reset = () => (setAsk(false), setModel(''));
  const add = async () => {
    setBusy(true);
    try {
      const url = other ? baseUrl : undefined;
      const pick = model.trim() || (await modelCheck(conn, kind, apiKey, url).then((r) => r.suggested ?? r.models[0] ?? ''));
      if (!pick) return setAsk(true);
      await modelConnect(conn, kind, apiKey, pick, url);
      toast(other ? t('settings.models.addedServer') : t('settings.added', { name: label(picked) }), false, 'success');
      setApiKey('');
      setBaseUrl('');
      reset();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const ready = !busy && (other ? !!baseUrl.trim() : !!apiKey.trim()) && (!ask || !!model.trim());
  return (
    <>
      <h2 className="st-h2">{t('settings.models.addTitle')}</h2>
      <div className="st-card" onKeyDown={(e) => e.key === 'Enter' && ready && void add()}>
        <div className="st-row">
          <div className="st-rt">
            <b>{t('settings.models.provider')}</b>
          </div>
          <div className="st-rc">
            <div className="seg" role="radiogroup" aria-label={t('settings.models.provider')}>
              {KINDS.map((k) => (
                <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className={kind === k.id ? 'on' : ''} onClick={() => (setKind(k.id), reset())}>
                  {label(k)}
                </button>
              ))}
            </div>
          </div>
        </div>
        {other ? (
          <div className="st-row">
            <div className="st-rt">
              <b>{t('settings.models.serverAddress')}</b>
            </div>
            <div className="st-rc">
              <input className="st-in" value={baseUrl} spellCheck={false} aria-label={t('settings.models.serverAddress')} placeholder="http://localhost:11434/v1" onChange={(e) => (setBaseUrl(e.target.value), reset())} />
            </div>
          </div>
        ) : null}
        <div className="st-row">
          <div className="st-rt">
            <b>{t('settings.apiKey')}</b>
          </div>
          <div className="st-rc">
            <input className="st-in" type="password" value={apiKey} aria-label={t('settings.apiKey')} placeholder={picked.key ?? t('settings.models.optional')} onChange={(e) => (setApiKey(e.target.value), reset())} />
          </div>
        </div>
        {ask ? (
          <div className="st-row">
            <div className="st-rt">
              <b>{t('settings.model')}</b>
              <span>{t('settings.models.typeOne')}</span>
            </div>
            <div className="st-rc">
              <input className="st-in" value={model} spellCheck={false} aria-label={t('settings.model')} placeholder={t('settings.models.modelName')} onChange={(e) => setModel(e.target.value)} />
            </div>
          </div>
        ) : null}
        <div className="st-row sm-foot">
          <button className="btn pri" disabled={!ready} onClick={() => void add()}>{t(busy ? 'settings.adding' : 'settings.add')}</button>
        </div>
      </div>
    </>
  );
}
