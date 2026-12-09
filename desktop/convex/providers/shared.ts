import { siteUrl } from '../config';
import { CANVAS, CANVAS_ENV } from '../../src/shared/canvasAgent';

declare const process: { env: Record<string, string | undefined> };

export type Provider = 'google' | 'asana' | 'slack' | typeof CANVAS;

const ENV: Record<Provider, string> = { google: 'GOOGLE', asana: 'ASANA', slack: 'SLACK', [CANVAS]: CANVAS_ENV };

/** Public OAuth clients (PKCE, no secret). */
const PUBLIC: Provider[] = [CANVAS];

export function credentials(provider: Provider): { clientId: string; clientSecret: string } | null {
  const clientId = process.env[`${ENV[provider]}_CLIENT_ID`], clientSecret = process.env[`${ENV[provider]}_CLIENT_SECRET`] ?? '';
  return clientId && (clientSecret || PUBLIC.includes(provider)) ? { clientId, clientSecret } : null;
}

export function requireCredentials(provider: Provider): { clientId: string; clientSecret: string } {
  const c = credentials(provider);
  if (!c) throw new Error(`${ENV[provider]}_CLIENT_ID and ${ENV[provider]}_CLIENT_SECRET are not set`);
  return c;
}

export function redirectUri(provider: Provider): string {
  return `${siteUrl()}/oauth/${provider}/callback`;
}

/** A token set as stored on a connection. */
export interface Tokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string;
}

/** What a finished OAuth exchange produces. */
export interface Connected extends Tokens {
  accountId: string;
  label: string;
  meta: Record<string, unknown>;
}

/** An inbox item as a provider reports it; externalId is unique within the account. */
export interface InboxInput {
  externalId: string;
  kind: 'mention' | 'assigned' | 'comment' | 'completed' | 'dm' | 'reaction' | 'working' | 'ready' | 'question' | 'failed';
  title: string;
  body: string;
  author: string;
  authorAvatar?: string;
  context: string;
  url: string;
  createdAt: number;
  /** Images to copy into storage during sync (Slack only); never stored as-is. */
  files?: ProviderFile[];
  due?: string;
  section?: string;
  comments?: { gid?: string; author: string; authorAvatar?: string; text: string; createdAt: number; mine?: boolean; edited?: boolean }[];
}

/** Reactions by others on one of your messages or comments, as a provider reports them; inbox.upsertReactions decides what is new. */
export interface ReactionInput {
  externalId: string;
  title: string;
  body: string;
  context: string;
  url: string;
  /** When your message or comment was posted. */
  postedAt: number;
  reactions: { name: string; image?: string; by: { name: string; avatar?: string }[] }[];
}

/** A file to copy; `size` is the original's size in bytes when `src` is the original, as Slack reports it. */
export interface ProviderFile { id: string; src: string; width?: number; height?: number; size?: number }

export function expiresAt(expiresIn: unknown): number | undefined {
  return typeof expiresIn === 'number' ? Date.now() + expiresIn * 1000 : undefined;
}

/** Drops undefined fields; Convex values cannot hold undefined. */
export function compact<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}

/** fetch + JSON with a short, readable error that ends up on the connection. */
export async function request<T = any>(name: string, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!res.ok) {
    const detail = body?.error_description ?? body?.error?.message ?? body?.errors?.[0]?.message ?? body?.error ?? text.slice(0, 120);
    throw new ProviderError(`${name} ${res.status}${detail ? `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`, res.status);
  }
  return body as T;
}

export class ProviderError extends Error {
  /** `retryAfter`: seconds the service asked to wait before trying again. `retryable`: the service said the same call can be tried again. */
  constructor(message: string, readonly status: number, readonly code?: string, readonly retryAfter?: number, readonly retryable?: boolean) {
    super(message);
  }
}

/** A service asking to slow down: a 429, Slack's ratelimited, or a rate_limited refusal. */
export const rateLimited = (e: unknown): e is ProviderError =>
  e instanceof ProviderError && (e.status === 429 || e.code === 'rate_limited' || e.code === 'ratelimited' || /\bHTTP 429\b|\bratelimited\b|\brate[_ ]limited\b/i.test(e.message));

export function form(data: Record<string, string>): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() };
}

export const bearer = (token: string): RequestInit => ({ headers: { Authorization: `Bearer ${token}` } });

/**
 * Whether a provider's sign-in uses PKCE. Slack's only once SLACK_PKCE=1, because Slack takes PKCE only from an app
 * with its PKCE setting on, which can't be turned off again and makes the app's refresh tokens expire in 30 days.
 */
export const usesPkce = (provider: Provider): boolean => provider !== 'slack' || process.env.SLACK_PKCE === '1';

/** A PKCE verifier and its S256 challenge. */
export async function pkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  return { verifier, challenge: b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))) };
}

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A consent URL's PKCE challenge, when the sign-in has one. */
export const challengeParams = (challenge?: string): Record<string, string> => (challenge ? { code_challenge: challenge, code_challenge_method: 'S256' } : {});

/** Collapses whitespace and cuts to n characters. */
export function clip(text: string, n: number): string {
  const s = text.replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}
