// The claim code's sign-in, shared by the deployment (convex/claim.ts) and every app that signs in with it.
//
// A claim code lasts CLAIM_TTL from the moment pnpm run setup mints it, and the deployment keeps only its SHA-256. Unless
// setup ran with --no-confirm, a device that enters it doesn't sign in yet: the deployment answers with a ClaimWait, and
// the device waits while the computer running setup shows its name, platform, time and check number and asks the owner.
// Once they say yes, the device signs in again with the same code and the request it was given.

import { t, type Translate } from './i18n';

export const CLAIM_TTL = 60 * 60_000;
/** How long a sign-in request waits for the owner's answer in the setup terminal before it times out. */
export const CONFIRM_TTL = 3 * 60_000;
/** Requests that may wait at once; more are refused until the owner answers or they time out. */
export const MAX_WAITING = 5;

/** What a device hears back while its sign-in waits for the owner (a ConvexError's data). */
export interface ClaimWait {
  kind: 'confirm';
  /** Sent back with the code to finish signing in, and to ask how the request stands. Only this device has it. */
  request: string;
  /** Four digits setup shows beside the request, so the owner can tell their own device's request from someone else's. */
  check: string;
  /** When the request times out. */
  until: number;
}

/**
 * A device's name or platform as the deployment keeps it: one line of at most `max` characters with escape sequences
 * and control, format and line-break characters dropped, look-alike forms folded, and stacked accents and spaces cut
 * down, so it can't redraw the setup terminal or a sign-in notice. scripts/setup.mjs cleans it again when it prints.
 */
export function deviceLabel(s: string | undefined, max: number): string {
  const clean = (s ?? '')
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?|\x1b\[[0-?]*[ -/]*[@-~]|\x9b[0-?]*[ -/]*[@-~]|\x1b[ -/]*[0-~]?/g, '')
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/\s+/gu, ' ')
    .trim();
  return [...clean].slice(0, max).join('').trimEnd();
}

/** How a sign-in request stands, for the waiting device (claim:request). */
export type RequestState = 'waiting' | 'approved' | 'declined' | 'expired' | 'gone';

export const CLAIM_EXPIRED = 'That claim code has expired. Claim codes last an hour. Run pnpm run setup -- --new-claim-code for a new one.';
export const DECLINED = 'The sign-in was declined on the computer running setup.';
export const TIMED_OUT = 'Nobody confirmed the sign-in on the computer running setup in time. Sign in again to send a new request.';
export const GONE = 'That claim code was used or replaced while this device waited. Run pnpm run setup -- --new-claim-code for a new one.';
export const TOO_MANY = 'Too many sign-ins are waiting for the owner. Answer them on the computer running setup, then try again.';

/** The ClaimWait in a failed sign-in's error, or null for any other failure. */
export function claimWait(e: unknown): ClaimWait | null {
  const data = (e as { data?: unknown } | null)?.data;
  if (!data || typeof data !== 'object') return null;
  const w = data as Partial<ClaimWait>;
  return w.kind === 'confirm' && typeof w.request === 'string' && typeof w.check === 'string' && typeof w.until === 'number' ? (w as ClaimWait) : null;
}

/** Why a request that stopped waiting didn't end in a sign-in; null for one the owner approved. */
export function requestOutcome(state: RequestState): string | null {
  if (state === 'approved') return null;
  return t(state === 'declined' ? 'shell.claim.declined' : state === 'gone' ? 'shell.claim.gone' : 'shell.claim.timedOut');
}

/**
 * Waits for the owner's answer: asks how the request stands every `every` ms until it stops waiting, it times out, or
 * `signal` aborts (which answers 'gone' without asking again). A failed read is retried at the next tick.
 */
export async function untilAnswered(read: () => Promise<RequestState>, wait: Pick<ClaimWait, 'until'>, opts: { every?: number; signal?: AbortSignal; now?: () => number } = {}): Promise<RequestState> {
  const every = opts.every ?? 2000, now = opts.now ?? Date.now;
  for (;;) {
    if (opts.signal?.aborted) return 'gone';
    const state = await read().catch(() => 'waiting' as const);
    if (state !== 'waiting') return state;
    if (now() > wait.until + every) return 'expired';
    await new Promise<void>((done) => {
      const t = setTimeout(done, every);
      opts.signal?.addEventListener('abort', () => (clearTimeout(t), done()), { once: true });
    });
  }
}

/** The platform a device reports when it signs in, in the words setup and Devices show. */
export function platformName(platform: string): string {
  return ({ darwin: 'macOS', win32: 'Windows', linux: 'Linux', ios: 'iOS', android: 'Android', web: 'Web' } as Record<string, string>)[platform] ?? (platform || 'unknown platform');
}

/** A sign-in on another device, for the notice every signed-in device shows (account:signIns). */
export interface SignInNotice {
  id: string;
  device: string;
  platform: string;
  via: 'claim' | 'pairing';
  at: number;
}

/** The notice's words, for a desktop notification, a push, or the in-app banner; `when` is like "at 14:32" or "just now". */
export function signInNoticeText(n: Pick<SignInNotice, 'device' | 'platform'>, when: string, tr: Translate = t): { title: string; body: string } {
  const device = `${n.device || tr('notice.signIn.newDevice')}${n.platform ? ` (${platformName(n.platform)})` : ''}`;
  return { title: tr('notice.signIn.title'), body: tr('notice.signIn.body', { device, when }) };
}
