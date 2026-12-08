import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, getToken, setToken, UNAUTHORIZED_EVENT } from '../api/client';
import type { Organization, User } from '../api/types';

export type AuthMode = 'login' | 'register';

export interface Session {
  user: User;
  organization: Organization;
  role: string;
}

interface AuthValue {
  session: Session | null;
  ready: boolean;
  pending: boolean;
  error: string | null;
  signIn: (mode: AuthMode, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const SESSION_KEY = 'kepler.auth.session';

const AuthContext = createContext<AuthValue | null>(null);

function readSession(): Session | null {
  if (!getToken()) return null;
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

function writeSession(session: Session | null): void {
  if (session) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else {
    sessionStorage.removeItem(SESSION_KEY);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => readSession());
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clear = useCallback(() => {
    setToken(null);
    writeSession(null);
    setSession(null);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      writeSession(null);
      setSession(null);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const current = readSession();
    if (!current) {
      setReady(true);
      return;
    }

    api
      .me()
      .then((me) => {
        if (cancelled) return;
        const next: Session = {
          user: me.user,
          organization: me.organization,
          role: me.role,
        };
        writeSession(next);
        setSession(next);
      })
      .catch(() => {
        if (!cancelled) clear();
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [clear]);

  const signIn = useCallback(async (mode: AuthMode, email: string, password: string) => {
    setPending(true);
    setError(null);
    try {
      const auth = mode === 'login' ? await api.login(email, password) : await api.register(email, password);
      const next: Session = {
        user: auth.user,
        organization: auth.organization,
        role: auth.role,
      };
      setToken(auth.token);
      writeSession(next);
      setSession(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign in failed');
      throw cause;
    } finally {
      setPending(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // The local session is cleared even when the server session is already gone.
    } finally {
      clear();
    }
  }, [clear]);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      ready,
      pending,
      error,
      signIn,
      signOut,
      clearError: () => setError(null),
    }),
    [session, ready, pending, error, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
