import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { dirname } from 'node:path';
import type { Permission, Role } from '../shared/commandCenter';
import type { KeplerSqliteAdapter } from './sqliteStore';

export const SESSION_COOKIE_NAME = 'kepler_session';

const VALID_ROLES: ReadonlySet<Role> = new Set([
  'owner',
  'admin',
  'tech_lead',
  'developer',
  'devops',
  'reviewer',
  'observer',
]);

const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  owner: new Set([
    'read',
    'projects:write',
    'tasks:write',
    'runs:manage',
    'approvals:request',
    'approvals:decide',
    'incidents:write',
    'docs:write',
    'integrations:write',
    'governance:write',
    'audit:read',
  ]),
  admin: new Set([
    'read',
    'projects:write',
    'tasks:write',
    'runs:manage',
    'approvals:request',
    'approvals:decide',
    'incidents:write',
    'docs:write',
    'integrations:write',
    'governance:write',
    'audit:read',
  ]),
  tech_lead: new Set([
    'read',
    'projects:write',
    'tasks:write',
    'runs:manage',
    'approvals:request',
    'approvals:decide',
    'incidents:write',
    'docs:write',
    'audit:read',
  ]),
  devops: new Set([
    'read',
    'projects:write',
    'tasks:write',
    'runs:manage',
    'approvals:request',
    'approvals:decide',
    'incidents:write',
    'docs:write',
    'integrations:write',
    'audit:read',
  ]),
  developer: new Set([
    'read',
    'tasks:write',
    'runs:manage',
    'approvals:request',
    'incidents:write',
    'docs:write',
  ]),
  reviewer: new Set(['read', 'approvals:request', 'approvals:decide', 'docs:write', 'audit:read']),
  observer: new Set(['read']),
};

export function isValidRole(role: unknown): role is Role {
  return typeof role === 'string' && VALID_ROLES.has(role as Role);
}

export function hasPermission(role: Role, perm: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(perm) ?? false;
}

export function isLoopbackBindHost(host: string): boolean {
  const clean = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return clean === '127.0.0.1' || clean === 'localhost' || clean === '::1';
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  if (!salt || !hex) return false;
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(hex, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyHmacSha256Signature(
  raw: Buffer | string,
  secret: string,
  signatureHeader: string | undefined,
  prefix = 'sha256=',
): boolean {
  if (!secret || !signatureHeader) return false;
  const expected = `${prefix}${createHmac('sha256', secret).update(raw).digest('hex')}`;
  return timingSafeStringEqual(signatureHeader.trim(), expected);
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function buildSessionCookieHeader(token: string | null, opts: { secure?: boolean } = {}): string {
  const attrs = ['Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (opts.secure) attrs.push('Secure');
  if (!token) {
    attrs.push('Max-Age=0');
    return `${SESSION_COOKIE_NAME}=; ${attrs.join('; ')}`;
  }
  attrs.push(`Max-Age=${7 * 24 * 3600}`);
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; ${attrs.join('; ')}`;
}

export function redactSecrets(input: string): string {
  if (!input) return '';
  return input
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [REDACTED]')
    .replace(/\b(sk-(?:proj-|ant-)?[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[0-9A-Za-z-]{12,}|AKIA[0-9A-Z]{16})\b/g, '[REDACTED]')
    .replace(/([?&](?:token|key|secret|password|apikey|api_key)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/(https?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi, '$1[REDACTED]:[REDACTED]@');
}

export function sanitizeHttpUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
    if (u.username || u.password) return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

export function validateGitHubRepoSlug(
  slug: string,
): { owner: string; name: string; fullName: string } | null {
  const clean = slug.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/');
  if (parts.length !== 2) return null;
  const [owner, name] = parts;
  if (!/^[A-Za-z0-9_.-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(name)) return null;
  if (owner === '.' || owner === '..' || name === '.' || name === '..') return null;
  return { owner, name, fullName: `${owner}/${name}` };
}

export function isCloudMetadataAddress(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return (
    lower === '169.254.169.254' ||
    lower === 'metadata.google.internal' ||
    lower === 'metadata' ||
    lower === '100.100.100.200' ||
    lower.startsWith('fd00:ec2::')
  );
}

function isPrivateIpAddress(ip: string): boolean {
  let clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (clean.startsWith('::ffff:')) {
    clean = clean.slice(7);
  }
  const kind = isIP(clean);
  if (kind === 4) {
    const octets = clean.split('.').map((n) => Number.parseInt(n, 10));
    if (octets.length !== 4 || octets.some((n) => Number.isNaN(n))) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (kind === 6) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
    if (clean.startsWith('fe8') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
      return true;
    }
    return false;
  }
  return false;
}

export function validateExternalUrl(
  rawUrl: string,
  options: { allowPrivate?: boolean } = {},
): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: false, error: 'URL is required' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only http:// and https:// URLs are permitted' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Credentials embedded in URL are not allowed' };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return { ok: false, error: 'URL host is missing' };
  if (isCloudMetadataAddress(host)) {
    return { ok: false, error: 'Cloud metadata addresses are blocked for security' };
  }
  if (!options.allowPrivate) {
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return { ok: false, error: 'Private or local network hostnames are blocked' };
    }
    if (isIP(host) !== 0 && isPrivateIpAddress(host)) {
      return { ok: false, error: 'Private or loopback IP addresses are blocked' };
    }
  }
  return { ok: true, url: parsed };
}

export async function validateAndResolveExternalUrl(
  rawUrl: string,
  options: { allowPrivate?: boolean } = {},
): Promise<{ ok: true; url: URL; addresses?: string[] } | { ok: false; error: string }> {
  const base = validateExternalUrl(rawUrl, options);
  if (!base.ok) return base;
  const host = base.url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) !== 0) {
    return { ok: true, url: base.url, addresses: [host] };
  }
  try {
    const records = await lookup(host, { all: true });
    const addresses = records.map((r) => r.address);
    if (!options.allowPrivate) {
      for (const addr of addresses) {
        if (isCloudMetadataAddress(addr) || isPrivateIpAddress(addr)) {
          return { ok: false, error: `Resolved IP address (${addr}) is in a blocked private or metadata range` };
        }
      }
    }
    return { ok: true, url: base.url, addresses };
  } catch {
    return { ok: true, url: base.url };
  }
}

export function selfApprovalBlocked<T extends { id: string; role: Role; status: string }>(
  requesterUserId: string | undefined,
  actorUserId: string,
  users: T[],
  canAccess?: (u: T) => boolean,
): boolean {
  if (!requesterUserId || requesterUserId !== actorUserId) return false;
  return users.some(
    (u) =>
      u.id !== actorUserId &&
      u.status === 'active' &&
      hasPermission(u.role, 'approvals:decide') &&
      (canAccess ? canAccess(u) : true),
  );
}

let vaultKeyFilePath: string | null = null;
let cachedVaultKey: Buffer | null = null;
let ephemeralKeyMode = false;

export function configureVaultKeyFile(filePath: string): void {
  vaultKeyFilePath = filePath;
  cachedVaultKey = null;
}

export function configureWorkspaceEncryption(keyInput?: string): void {
  if (keyInput && keyInput.trim()) {
    cachedVaultKey = createHash('sha256').update(keyInput.trim()).digest();
    ephemeralKeyMode = false;
  } else {
    cachedVaultKey = null;
  }
}

function resolveVaultKey(): Buffer {
  if (cachedVaultKey) return cachedVaultKey;
  const envKey = process.env.KEPLER_ENCRYPTION_KEY?.trim() || process.env.AUTCIR_ENCRYPTION_KEY?.trim();
  if (envKey) {
    cachedVaultKey = createHash('sha256').update(envKey).digest();
    ephemeralKeyMode = false;
    return cachedVaultKey;
  }
  if (vaultKeyFilePath) {
    try {
      if (existsSync(vaultKeyFilePath)) {
        const hex = readFileSync(vaultKeyFilePath, 'utf8').trim();
        if (/^[0-9a-f]{64}$/i.test(hex)) {
          cachedVaultKey = Buffer.from(hex, 'hex');
          ephemeralKeyMode = false;
          return cachedVaultKey;
        }
      }
      mkdirSync(dirname(vaultKeyFilePath), { recursive: true });
      const generated = randomBytes(32);
      writeFileSync(vaultKeyFilePath, generated.toString('hex'), { mode: 0o600 });
      cachedVaultKey = generated;
      ephemeralKeyMode = false;
      return cachedVaultKey;
    } catch {
      // Fall through to ephemeral key
    }
  }
  cachedVaultKey = randomBytes(32);
  ephemeralKeyMode = true;
  return cachedVaultKey;
}

export function isUsingEphemeralEncryptionKey(): boolean {
  resolveVaultKey();
  return ephemeralKeyMode;
}

export function sealSecret(plain: string): string {
  const key = resolveVaultKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function unsealSecret(sealed: string | undefined): string | null {
  if (!sealed) return null;
  const parts = sealed.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  try {
    const [, ivHex, tagHex, dataHex] = parts;
    const decipher = createDecipheriv('aes-256-gcm', resolveVaultKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export class RateLimiter {
  private readonly windows = new Map<string, number[]>();
  private readonly authFailures = new Map<string, { count: number; lockedUntil: number }>();

  check(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const lock = this.authFailures.get(key);
    if (lock && lock.lockedUntil > now) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((lock.lockedUntil - now) / 1000)) };
    }
    const cutoff = now - windowMs;
    const hits = (this.windows.get(key) ?? []).filter((ts) => ts > cutoff);
    if (hits.length >= limit) {
      const oldest = hits[0] ?? now;
      this.windows.set(key, hits);
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
    }
    hits.push(now);
    this.windows.set(key, hits);
    return { allowed: true, retryAfterSec: 0 };
  }

  recordAuthFailure(key: string, maxFailures: number, lockoutMs: number): { locked: boolean } {
    const now = Date.now();
    const current = this.authFailures.get(key);
    const nextCount = current && current.lockedUntil <= now ? current.count + 1 : 1;
    if (nextCount >= maxFailures) {
      this.authFailures.set(key, { count: nextCount, lockedUntil: now + lockoutMs });
      return { locked: true };
    }
    this.authFailures.set(key, { count: nextCount, lockedUntil: 0 });
    return { locked: false };
  }

  resetAuthFailures(key: string): void {
    this.authFailures.delete(key);
  }
}

export interface SessionRecord {
  token: string;
  userId: string;
  expiresAt: string;
}

export class SessionManager {
  private readonly sessions = new Map<string, SessionRecord>();

  constructor(private readonly sqlite?: KeplerSqliteAdapter) {}

  create(userId: string, ttlMs = 7 * 24 * 60 * 60 * 1000): SessionRecord {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    const record: SessionRecord = { token, userId, expiresAt };
    this.sessions.set(token, record);
    this.sqlite?.saveSession?.(token, userId, expiresAt);
    return record;
  }

  get(token: string): SessionRecord | null {
    if (!token) return null;
    let rec = this.sessions.get(token) ?? this.sqlite?.getSession?.(token) ?? null;
    if (!rec) return null;
    if (Date.parse(rec.expiresAt) <= Date.now()) {
      this.revoke(token);
      return null;
    }
    this.sessions.set(token, rec);
    return rec;
  }

  revoke(token: string): void {
    this.sessions.delete(token);
    this.sqlite?.deleteSession?.(token);
  }

  revokeAllForUser(userId: string): void {
    for (const [token, rec] of this.sessions.entries()) {
      if (rec.userId === userId) this.sessions.delete(token);
    }
    this.sqlite?.deleteSessionsForUser?.(userId);
  }
}
