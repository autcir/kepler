import { useState, type FormEvent, type ReactElement } from 'react';
import { Globe2, KeyRound, Lock, Palette, ShieldCheck } from 'lucide-react';
import type { AuthStatus, UserPublic } from '../../../shared/commandCenter';
import keplerLogo from '../assets/kepler/primary.svg';
import { api, setSessionToken } from './apiClient';
import { AUTCIR_THEMES, getThemeById, type AutCirThemeId } from './themes';

interface AuthGateProps {
  status: AuthStatus;
  theme: AutCirThemeId;
  onSelectTheme: (themeId: AutCirThemeId) => void;
  onAuthenticated: (user: UserPublic) => void;
}

export function AuthGate({ status, theme, onSelectTheme, onAuthenticated }: AuthGateProps): ReactElement {
  const themeMode = getThemeById(theme).mode;
  const isClaimMode = !status.claimed;
  const [inviteMode, setInviteMode] = useState(false);
  const [organizationName, setOrganizationName] = useState(
    status.organizationName && status.organizationName !== 'AutCir Engineering'
      ? status.organizationName
      : 'Kepler Workspace',
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configuredOidc = (status.oidcProviders ?? []).filter((p) => p.configured);

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = isClaimMode
        ? await api.claimWorkspace({ email, name, password, organizationName })
        : inviteMode
          ? await api.acceptTeamInvite({ token: inviteToken.trim(), name, password })
          : await api.login({ email, password });
      setSessionToken(result.token);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleOidcStart(provider: 'github' | 'google' | 'okta'): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      const res = await api.startOidcLogin(provider);
      window.location.assign(res.authorizeUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to start ${provider} SSO`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cc-auth-page" data-cc-theme={theme} data-cc-mode={themeMode}>
      <div className="cc-auth-card">
        <div className="cc-auth-brand" style={{ justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img width="152" height="40" src={keplerLogo} alt="Kepler" />
          </div>
          <label
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--cc-text-2)' }}
            title="Select workspace theme"
          >
            <Palette size={13} aria-hidden="true" />
            <select
              aria-label="Workspace theme"
              className="cc-select"
              style={{ height: 28, fontSize: 11.5, padding: '0 22px 0 8px', width: 'auto' }}
              value={theme}
              onChange={(e) => onSelectTheme(e.target.value as AutCirThemeId)}
            >
              {AUTCIR_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <h1 className="cc-auth-title">
          {isClaimMode
            ? 'Initialize Workspace Owner'
            : inviteMode
              ? `Accept Invite to ${status.organizationName}`
              : `Sign in to ${status.organizationName}`}
        </h1>
        <p className="cc-auth-sub">
          {isClaimMode
            ? 'First-run setup: create the initial RBAC Owner account. Credentials are hashed server-side with scrypt and sessions use HttpOnly cookies.'
            : inviteMode
              ? 'Redeem your single-use team invite token and set a password (min. 10 characters) to join the workspace.'
              : 'Authenticate with your team account. Permissions, approvals, and integration secrets are enforced on the server.'}
        </p>

        {error && <div className="cc-alert error">{error}</div>}

        <form onSubmit={handleSubmit}>
          {isClaimMode && (
            <>
              <div className="cc-field">
                <label className="cc-label" htmlFor="cc-org">Organization Name</label>
                <input
                  id="cc-org"
                  className="cc-input"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  required
                />
              </div>
              <div className="cc-field">
                <label className="cc-label" htmlFor="cc-name">Full Name</label>
                <input
                  id="cc-name"
                  className="cc-input"
                  placeholder="Elena Rossi"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          {!isClaimMode && inviteMode && (
            <>
              <div className="cc-field">
                <label className="cc-label" htmlFor="cc-invite-token">Invite Token</label>
                <input
                  id="cc-invite-token"
                  className="cc-input cc-mono"
                  placeholder="Paste single-use invite token..."
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  required
                />
              </div>
              <div className="cc-field">
                <label className="cc-label" htmlFor="cc-invite-name">Full Name</label>
                <input
                  id="cc-invite-name"
                  className="cc-input"
                  placeholder="Marco Bianchi"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          {(isClaimMode || !inviteMode) && (
            <div className="cc-field">
              <label className="cc-label" htmlFor="cc-email">Email</label>
              <input
                id="cc-email"
                type="email"
                className="cc-input"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          )}

          <div className="cc-field">
            <label className="cc-label" htmlFor="cc-pass">
              {isClaimMode || inviteMode ? 'Password (min. 10 characters)' : 'Password'}
            </label>
            <input
              id="cc-pass"
              type="password"
              className="cc-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={isClaimMode || inviteMode ? 10 : 1}
              required
            />
          </div>

          <button type="submit" className="cc-btn cc-btn-primary" style={{ width: '100%', height: 36 }} disabled={busy}>
            {isClaimMode ? <ShieldCheck size={15} /> : inviteMode ? <KeyRound size={15} /> : <Lock size={15} />}
            {busy
              ? 'Authenticating...'
              : isClaimMode
                ? 'Initialize Workspace & Sign In'
                : inviteMode
                  ? 'Redeem Invite & Join Workspace'
                  : 'Sign In'}
          </button>
        </form>

        {!isClaimMode && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              className="cc-btn cc-btn-ghost cc-btn-sm"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => {
                setInviteMode((v) => !v);
                setError(null);
              }}
            >
              <KeyRound size={12} />
              {inviteMode ? 'Back to Email Sign-In' : 'Have a team invite token?'}
            </button>

            {configuredOidc.length > 0 && !inviteMode && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 8, borderTop: '1px solid var(--cc-border)' }}>
                <span style={{ fontSize: 11, color: 'var(--cc-text-3)', textAlign: 'center' }}>Or continue with Enterprise SSO</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {configuredOidc.map((provider) => (
                    <button
                      key={provider.id}
                      type="button"
                      className="cc-btn cc-btn-sm"
                      style={{ flex: 1, justifyContent: 'center' }}
                      disabled={busy}
                      onClick={() => void handleOidcStart(provider.id)}
                    >
                      <Globe2 size={12} />
                      {provider.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--cc-border)', fontSize: 11, color: 'var(--cc-text-3)' }}>
          Control Plane: {status.erosConfigured ? 'EROS endpoint configured' : 'Standalone workspace mode (EROS unconfigured)'}
        </div>
      </div>
    </div>
  );
}
