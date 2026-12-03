import { describe, expect, it, vi } from 'vitest';
import { createAuthSession, REFRESH_EARLY_MS, tokenExpiry, type AuthTokens } from './authSession';

const jwt = (expSeconds: number) => `h.${btoa(JSON.stringify({ exp: expSeconds })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}.s`;
const T0 = 1_800_000_000_000;

/** A session whose refreshes wait until the test answers them. */
function setup(start: string | null = 'r0') {
  let at = T0;
  const calls: { refreshToken: string; answer: (r: AuthTokens | null) => void; fail: () => void }[] = [];
  const save = vi.fn<(r: string | null) => void>();
  const ended = vi.fn();
  const session = createAuthSession(start, {
    refresh: (refreshToken) => new Promise((resolve, reject) => void calls.push({ refreshToken, answer: resolve, fail: () => reject(new Error('offline')) })),
    save,
    ended,
    now: () => at,
  });
  return { session, calls, save, ended, tick: (ms: number) => void (at += ms) };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('authSession', () => {
  it('reads a JWT expiry, and 0 for anything else', () => {
    expect(tokenExpiry(jwt(1_800_000_600))).toBe(1_800_000_600_000);
    expect(tokenExpiry('not.a-jwt')).toBe(0);
    expect(tokenExpiry('')).toBe(0);
  });

  it('answers null with no session and never calls the deployment', async () => {
    const { session, calls } = setup(null);
    expect(session.signedIn()).toBe(false);
    expect(await session.token()).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('runs one refresh at a time and shares it, then keeps the token until a minute before it expires', async () => {
    const { session, calls, save, tick } = setup();
    const a = session.token(), b = session.token();
    expect(calls).toHaveLength(1);
    expect(calls[0].refreshToken).toBe('r0');
    const fresh = jwt(T0 / 1000 + 600);
    calls[0].answer({ token: fresh, refreshToken: 'r1' });
    expect(await a).toBe(fresh);
    expect(await b).toBe(fresh);
    expect(save).toHaveBeenLastCalledWith('r1');
    tick(600_000 - REFRESH_EARLY_MS - 1);
    expect(await session.token()).toBe(fresh);
    expect(calls).toHaveLength(1);
    tick(2);
    void session.token();
    expect(calls).toHaveLength(2);
    expect(calls[1].refreshToken).toBe('r1');
  });

  it('refreshes when Convex forces it even with a good token', async () => {
    const { session, calls } = setup();
    session.start({ token: jwt(T0 / 1000 + 3600), refreshToken: 'r1' });
    void session.token(true);
    expect(calls.map((c) => c.refreshToken)).toEqual(['r1']);
  });

  it('counts a refresh answered without tokens as signed out', async () => {
    const { session, calls, save, ended } = setup();
    const p = session.token();
    calls[0].answer(null);
    expect(await p).toBeNull();
    expect(session.signedIn()).toBe(false);
    expect(save).toHaveBeenLastCalledWith(null);
    expect(ended).toHaveBeenCalledOnce();
    expect(await session.token()).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it('keeps the session offline, handing back a token that is still valid', async () => {
    const { session, calls, save, tick } = setup();
    const good = session.start({ token: jwt(T0 / 1000 + 30), refreshToken: 'r1' });
    const p = session.token();
    calls[0].fail();
    expect(await p).toBe(good);
    expect(session.signedIn()).toBe(true);
    expect(save).not.toHaveBeenCalledWith(null);
    tick(31_000);
    const q = session.token();
    await flush();
    calls[1].fail();
    expect(await q).toBeNull();
    expect(session.signedIn()).toBe(true);
  });

  it('never brings back a session signed out while its refresh was on the way', async () => {
    const { session, calls, save } = setup();
    const p = session.token();
    session.forget();
    calls[0].answer({ token: jwt(T0 / 1000 + 600), refreshToken: 'r1' });
    expect(await p).toBeNull();
    expect(session.signedIn()).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });
});
