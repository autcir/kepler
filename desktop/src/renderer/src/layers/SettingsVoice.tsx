// Settings › Integrations: ElevenLabs, for voice input. The person pastes their own key; Convex checks it with
// ElevenLabs, then stores it sealed (convex/voice.ts). Without one, voice uses the deployment's fallback or stays off.
import { useState, type ReactElement } from 'react';
import { useVoiceStatus, voiceConnect, voiceDisconnect } from '../../../shared/agentClient';
import { errorText, useAgentConn } from '../data';
import { ago } from '../integrationsData';
import { toast } from '../store';
import { BrandMark } from '../ProviderMark';
import { ConfirmDisconnect } from './SettingsIntegrations';
import { useT } from '../../../shared/i18n/react';

export function VoiceCard(): ReactElement {
  const conn = useAgentConn(), status = useVoiceStatus(conn);
  const [adding, setAdding] = useState(false), [key, setKey] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [doomed, setDoomed] = useState(false);
  const connected = status?.elevenlabs ?? null;
  const t = useT();
  const close = () => (setAdding(false), setKey(''), setError(null));
  const save = () => {
    if (!conn || !key.trim() || busy) return;
    setBusy(true);
    setError(null);
    void voiceConnect(conn, key)
      .then(() => (close(), toast(t('settings.connectedName', { name: 'ElevenLabs' }), false, 'success')), (e: unknown) => setError(errorText(e)))
      .finally(() => setBusy(false));
  };
  return (
    <section className="st-card si-card" aria-label="ElevenLabs">
      <div className="si-head">
        <span className="si-logo">
          <BrandMark mark={{ mono: 'elevenlabs' }} size={18} />
        </span>
        <div className="st-rt">
          <b>ElevenLabs</b>
          <span>{t('settings.voice.purpose')}</span>
        </div>
        <div className="st-rc">
          {status && !connected && !adding ? (
            <button className="btn pri" disabled={!conn} onClick={() => setAdding(true)}>
              {t('settings.voice.addKey')}
            </button>
          ) : null}
        </div>
      </div>
      {adding ? (
        <div className="si-acct">
          <div className="si-arow si-key">
            <div className="si-at">
              <b>{t('settings.apiKey')}</b>
              <span className={error ? 'bad' : ''} role={error ? 'alert' : undefined}>{error ?? t('settings.voice.checked')}</span>
            </div>
            <input className="st-in" type="password" value={key} autoFocus spellCheck={false} aria-label={t('settings.voice.keyLabel')} placeholder="sk_…" onChange={(e) => (setKey(e.target.value), setError(null))} onKeyDown={(e) => (e.key === 'Enter' ? save() : e.key === 'Escape' ? close() : undefined)} />
            <div className="si-acts">
              <button className="btn ghost" disabled={busy} onClick={close}>
                {t('settings.cancel')}
              </button>
              <button className="btn pri" disabled={busy || !key.trim()} onClick={save}>
                {t(busy ? 'settings.checking' : 'settings.save')}
              </button>
            </div>
          </div>
        </div>
      ) : status ? (
        <div className="si-acct">
          <div className="si-arow">
            <i className={`si-dot ${connected ? 'ok' : ''}`} />
            <div className="si-at">
              <b>{t(connected ? 'settings.connection.connected' : 'settings.voice.notConnected')}</b>
              <span>{connected ? t('settings.voice.usesScribe', { ago: ago(connected.connectedAt, Date.now()) }) : status.fallback ? t('settings.voice.usesFallback', { name: status.fallback }) : t('settings.voice.off')}</span>
            </div>
            {connected ? (
              <div className="si-acts">
                <button className="btn ghost" onClick={() => setAdding(true)}>
                  {t('settings.replaceKey')}
                </button>
                <button className="btn ghost" onClick={() => setDoomed(true)}>
                  {t('settings.disconnect')}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {doomed && conn ? (
        <ConfirmDisconnect
          name="ElevenLabs"
          text={status?.fallback ? t('settings.voice.disconnectFallback', { name: status.fallback }) : t('settings.voice.disconnectOff')}
          onCancel={() => setDoomed(false)}
          onConfirm={() => {
            setDoomed(false);
            void voiceDisconnect(conn).then(() => toast(t('settings.disconnectedName', { name: 'ElevenLabs' }), false, 'success'), (e: unknown) => toast(errorText(e), false, 'error'));
          }}
        />
      ) : null}
    </section>
  );
}
