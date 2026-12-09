// A device's sign-in to one yoji account (Convex Auth, convex/auth.ts), without the platform: the caller supplies how
// to reach auth:signIn and where the refresh token is kept. The Mac's src/main/session.ts follows the same rules, and
// the phone keeps one of these for the active account (mobile/src/data/accounts.ts).
//
// One refresh runs at a time and every caller shares it. An access token is reused until a minute before its JWT
// expires. A refresh the deployment answers without tokens means the session ended there, so the device counts as
// signed out; a refresh that never got an answer (offline, a deployment without Convex Auth yet) keeps the session
// and hands back the current token while it's still valid.

export interface AuthTokens {
  token: string;
  refreshToken: string;
}

export interface AuthSessionDeps {
  /** auth:signIn with { refreshToken }: its tokens, or null when the deployment ended the session. Throws when it can't be reached. */
  refresh(refreshToken: string): Promise<AuthTokens | null>;
  /** Keeps the rotated refresh token, or forgets it (null) once the session ended or was signed out. */
  save(refreshToken: string | null): void;
  /** Hears that the deployment ended the session. */
  ended?: () => void;
  now?: () => number;
}

export interface AuthSession {
  signedIn(): boolean;
  /** A short-lived access token, or null when not signed in. */
  token(force?: boolean): Promise<string | null>;
  /** Starts the session from a sign-in's tokens and answers the access token. */
  start(tokens: AuthTokens): string;
  /** Forgets the session here; a refresh still on its way can't bring it back. */
  forget(): void;
}

/** How early a token is refreshed before its JWT says it expires. */
export const REFRESH_EARLY_MS = 60_000;

/** When a JWT expires, in epoch ms; 0 when it can't be read. */
export function tokenExpiry(jwt: string): number {
  try {
    const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const exp = (JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '='))) as { exp?: unknown }).exp;
    return typeof exp === 'number' ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}

export function createAuthSession(refreshToken: string | null, deps: AuthSessionDeps): AuthSession {
  const now = deps.now ?? Date.now;
  let refresh = refreshToken ?? '';
  let token = '';
  let exp = 0;
  let inflight: Promise<string | null> | null = null;

  const use = (jwt: string): string => {
    token = jwt;
    exp = tokenExpiry(jwt);
    return jwt;
  };

  const forget = () => {
    refresh = '';
    token = '';
    exp = 0;
  };

  async function refreshNow(): Promise<string | null> {
    const used = refresh;
    if (!used) return null;
    try {
      const r = await deps.refresh(used);
      if (refresh !== used) return refresh ? token || null : null;
      if (!r) {
        forget();
        deps.save(null);
        deps.ended?.();
        return null;
      }
      refresh = r.refreshToken;
      deps.save(r.refreshToken);
      return use(r.token);
    } catch {
      return refresh === used && token && exp > now() ? token : null;
    }
  }

  return {
    signedIn: () => !!refresh,
    token(force = false) {
      if (!refresh) return Promise.resolve(null);
      if (!force && token && exp - now() > REFRESH_EARLY_MS) return Promise.resolve(token);
      return (inflight ??= refreshNow().finally(() => {
        inflight = null;
      }));
    },
    start(tokens) {
      refresh = tokens.refreshToken;
      deps.save(tokens.refreshToken);
      return use(tokens.token);
    },
    forget,
  };
}
