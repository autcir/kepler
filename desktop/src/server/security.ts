import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { dirname } from 'node:path';
import type { Permission, Role } from '../shared/commandCenter';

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

const ROLE_PERMISSIONS: Readonly<Record<Role, ReadonlySet<Permission>>> = {
  owner: new Set([
    'read',
    'projects:write',
    'repos:write',
    'repos:sync',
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
    'repos:write',
    'repos:sync',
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
    'repos:write',
    'repos:sync',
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
    'repos:write',
    'repos:sync',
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
    'repos:sync',
    'tasks:write',
    'runs:manage',
    'approvals:request',
    'incidents:write',
    'docs:write',
  ]),
  reviewer: new Set([
    'read',
    'approvals:request',
    'approvals:decide',
    'docs:write',
    'audit:read',
  ]),
  observer: new Set(['read']),
};

export function isValidRole(value: unknown): value is Role {
  return typeof value === 'string' && VALID_ROLES.has(value as Role);
}

export function hasPermission(role: Role, perm: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(perm) ?? false;
}

/**
 * Independence of review:
 * Blocks self-approval whenever another active user with `approvals:decide` permission
 * and project access exists; permits solo-admin bootstrap only when no peer approver exists.
 */
export function selfApprovalBlocked(
  requesterUserId: string | undefined,
  actorUserId: string,
  users: Array<{ id: string; role: Role; status: string }>,
  canAccess?: (user: { id: string; role: Role; status: string }) => boolean,
): boolean {
  if (!requesterUserId || requesterUserId !== actorUserId) return false;
  const hasOtherApprover = users.some(
    (u) =>
      u.id !== actorUserId &&
      u.status === 'active' &&
      hasPermission(u.role, 'approvals:decide') &&
      (!canAccess || canAccess(u)),
  );
  return hasOtherApprover;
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
    const expected = Buffer.from(hex, 'hex');
    const actual = scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

let vaultKeyBuffer: Buffer | null = null;
let ephemeralKeyMode = false;
let configuredVaultFile: string | null = null;

function resolveEncryptionKey(): Buffer {
  const envKey = (process.env.KEPLER_ENCRYPTION_KEY || process.env.AUTCIR_ENCRYPTION_KEY || '').trim();
  if (envKey) {
    ephemeralKeyMode = false;
    vaultKeyBuffer = scryptSync(envKey, 'kepler-vault-salt-v1', 32);
    return vaultKeyBuffer;
  }
  if (vaultKeyBuffer) return vaultKeyBuffer;

  const vaultPath = configuredVaultFile || (process.env.KEPLER_VAULT_KEY_PATH || '').trim();
  if (vaultPath) {
    try {
      if (existsSync(vaultPath)) {
        const raw = readFileSync(vaultPath, 'utf8').trim();
        const decoded = Buffer.from(raw, 'base64');
        if (decoded.length === 32) {
          vaultKeyBuffer = decoded;
          ephemeralKeyMode = false;
          return vaultKeyBuffer;
        }
      }
      mkdirSync(dirname(vaultPath), { recursive: true });
      const generated = randomBytes(32);
      writeFileSync(vaultPath, generated.toString('base64'), { encoding: 'utf8', mode: 0o600 });
      try {
        chmodSync(vaultPath, 0o600);
      } catch {
        // Best-effort permission tightening
      }
      vaultKeyBuffer = generated;
      ephemeralKeyMode = false;
      return vaultKeyBuffer;
    } catch {
      // Fall back to ephemeral process key if vault file cannot be written
    }
  }

  vaultKeyBuffer = randomBytes(32);
  ephemeralKeyMode = true;
  return vaultKeyBuffer;
}

export function configureVaultKeyFile(filePath: string): void {
  const trimmed = filePath.trim();
  if (!trimmed) return;
  configuredVaultFile = trimmed;
  vaultKeyBuffer = null;
  resolveEncryptionKey();
}

export function configureWorkspaceEncryption(secretOrPath?: string): void {
  if (secretOrPath && secretOrPath.trim()) {
    configureVaultKeyFile(secretOrPath.trim());
    return;
  }
  vaultKeyBuffer = null;
  resolveEncryptionKey();
}

export function isUsingEphemeralEncryptionKey(): boolean {
  if (!vaultKeyBuffer) resolveEncryptionKey();
  return ephemeralKeyMode;
}

export function sealSecret(plaintext: string): string {
  const key = resolveEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function unsealSecret(sealed: string | undefined): string | null {
  if (!sealed || !sealed.startsWith('v1:')) return null;
  const parts = sealed.split(':');
  if (parts.length !== 4) return null;
  try {
    const key = resolveEncryptionKey();
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const ciphertext = Buffer.from(parts[3], 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export const encryptSecret = sealSecret;
export const decryptSecret = unsealSecret;

export function redactSecrets(input: string): string {
  if (!input) return input;
  return input
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_GOOGLE_KEY]')
    .replace(/\bxox[abprs]-[0-9A-Za-z-]{10,}\b/g, '[REDACTED_SLACK_TOKEN]')
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED_AWS_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]')
    .replace(/([?&](?:token|key|secret|api_key|apikey|password|access_token)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/(https?:\/\/)([^:@\s]+):([^@\s]+)@/gi, '$1[REDACTED]:[REDACTED]@');
}

export function sanitizeHttpUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    parsed.username = '';
    parsed.password = '';
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function isLoopbackBindHost(host: string): boolean {
  const normalized = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized.startsWith('127.')
  );
}

export function isCloudMetadataAddress(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    normalized === '169.254.169.254' ||
    normalized === '169.254.170.2' ||
    normalized === 'metadata.google.internal' ||
    normalized === 'metadata' ||
    normalized === 'fd00:ec2::254'
  ) {
    return true;
  }
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (cleaned.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(cleaned.slice(7));
  }
  const version = isIP(cleaned);
  if (version === 4) {
    const octets = cleaned.split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('fe80:') || cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true;
    return false;
  }
  return false;
}

export function validateExternalUrl(raw: string): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'URL is required' };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL format' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are supported' };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'Embedded credentials in URLs are forbidden' };
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (isCloudMetadataAddress(host)) {
    return { ok: false, error: 'Cloud metadata addresses are blocked (SSRF protection)' };
  }
  const allowPrivate = process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true';
  if (!allowPrivate) {
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return { ok: false, error: `Private/loopback hostname "${host}" is blocked (SSRF protection)` };
    }
    if (isIP(host) && isPrivateOrReservedIp(host)) {
      return { ok: false, error: `Private/reserved IP "${host}" is blocked (SSRF protection)` };
    }
  }
  return { ok: true, url };
}

export async function validateAndResolveExternalUrl(
  raw: string,
): Promise<{ ok: true; url: URL; resolvedAddresses: string[] } | { ok: false; error: string }> {
  const basic = validateExternalUrl(raw);
  if (!basic.ok) return basic;
  const host = basic.url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const allowPrivate = process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true';

  if (isIP(host)) {
    return { ok: true, url: basic.url, resolvedAddresses: [host] };
  }

  try {
    const records = await lookup(host, { all: true, verbatim: true });
    const addresses = records.map((r) => r.address);
    if (addresses.length === 0) {
      return { ok: false, error: `Could not resolve hostname "${host}"` };
    }
    for (const addr of addresses) {
      if (isCloudMetadataAddress(addr)) {
        return { ok: false, error: 'Resolved host points to a blocked cloud metadata IP' };
      }
      if (!allowPrivate && isPrivateOrReservedIp(addr)) {
        return { ok: false, error: `Resolved IP ${addr} is in a private/loopback range (SSRF protection)` };
      }
    }
    return { ok: true, url: basic.url, resolvedAddresses: addresses };
  } catch {
    return { ok: false, error: `DNS lookup failed for "${host}"` };
  }
}

export function validateGitHubRepoSlug(
  raw: string,
): { owner: string; name: string; fullName: string } | null {
  const trimmed = raw.trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  if (!trimmed) return null;
  let candidate = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase() !== 'github.com') return null;
      candidate = parsed.pathname.replace(/^\/+|\/+$/g, '');
    } catch {
      return null;
    }
  }
  const parts = candidate.split('/').filter(Boolean);
  if (parts.length !== 2) return null;
  const [owner, name] = parts;
  if (!/^[A-Za-z0-9_.-]{1,60}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(name)) {
    return null;
  }
  if (owner === '.' || owner === '..' || name === '.' || name === '..') return null;
  return { owner, name, fullName: `${owner}/${name}` };
}

export function verifyHmacSha256Signature(
  rawBody: Buffer | string,
  secret: string,
  providedHeader: string | undefined,
  prefix = 'sha256=',
): boolean {
  if (!secret || !providedHeader) return false;
  const trimmed = providedHeader.trim();
  if (prefix && !trimmed.startsWith(prefix)) return false;
  const providedHex = prefix ? trimmed.slice(prefix.length) : trimmed;
  const expectedHex = createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeStringEqual(providedHex.toLowerCase(), expectedHex.toLowerCase());
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function buildSessionCookieHeader(
  token: string | null,
  options: { secure?: boolean; maxAgeSec?: number } = {},
): string {
  const secureFlag = options.secure ? '; Secure' : '';
  if (!token) {
    return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`;
  }
  const maxAge = options.maxAgeSec ?? 12 * 3600;
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureFlag}`;
}

export class RateLimiter {
  private readonly windows = new Map<string, number[]>();
  private readonly failures = new Map<string, { count: number; lockedUntil: number }>();

  check(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const lock = this.failures.get(key);
    if (lock && lock.lockedUntil > now) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((lock.lockedUntil - now) / 1000)) };
    }
    const cutoff = now - windowMs;
    const timestamps = (this.windows.get(key) ?? []).filter((t) => t > cutoff);
    if (timestamps.length >= limit) {
      const oldest = timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.windows.set(key, timestamps);
      return { allowed: false, retryAfterSec };
    }
    timestamps.push(now);
    this.windows.set(key, timestamps);
    return { allowed: true, retryAfterSec: 0 };
  }

  recordAuthFailure(key: string, maxFailures: number, lockoutMs: number): { locked: boolean; count: number } {
    const now = Date.now();
    const current = this.failures.get(key);
    const nextCount = current && current.lockedUntil > now ? current.count + 1 : (current?.count ?? 0) + 1;
    const locked = nextCount >= maxFailures;
    this.failures.set(key, {
      count: nextCount,
      lockedUntil: locked ? now + lockoutMs : 0,
    });
    return { locked, count: nextCount };
  }

  resetAuthFailures(key: string): void {
    this.failures.delete(key);
  }
}

export interface SessionRecord {
  token: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

export interface SessionStorageBackend {
  saveAuthSession?: (session: SessionRecord) => void;
  getAuthSession?: (token: string) => SessionRecord | null;
  deleteAuthSession?: (token: string) => void;
  deleteAuthSessionsForUser?: (userId: string) => void;
}

export class SessionManager {
  private readonly memory = new Map<string, SessionRecord>();

  constructor(private readonly backend?: SessionStorageBackend | null) {}

  create(userId: string, ttlMs = 12 * 3600_000): SessionRecord {
    const now = Date.now();
    const session: SessionRecord = {
      token: `kep_${randomBytes(32).toString('base64url')}`,
      userId,
      createdAt: now,
      expiresAt: now + ttlMs,
    };
    this.memory.set(session.token, session);
    this.backend?.saveAuthSession?.(session);
    return session;
  }

  get(token: string): SessionRecord | null {
    const now = Date.now();
    let session = this.memory.get(token) ?? null;
    if (!session && this.backend?.getAuthSession) {
      session = this.backend.getAuthSession(token);
      if (session) this.memory.set(token, session);
    }
    if (!session) return null;
    if (session.expiresAt <= now) {
      this.revoke(token);
      return null;
    }
    return session;
  }

  revoke(token: string): void {
    this.memory.delete(token);
    this.backend?.deleteAuthSession?.(token);
  }

  revokeAllForUser(userId: string): void {
    for (const [token, session] of this.memory.entries()) {
      if (session.userId === userId) this.memory.delete(token);
    }
    this.backend?.deleteAuthSessionsForUser?.(userId);
  }
}
