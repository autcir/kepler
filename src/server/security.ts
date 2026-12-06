import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { dirname } from 'node:path';
import type { AuditEvent, Permission, Role } from '../shared/commandCenter';

export const ALL_ROLES: readonly Role[] = [
  'owner',
  'admin',
  'tech_lead',
  'developer',
  'devops',
  'reviewer',
  'observer',
] as const;

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: [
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
  ],
  admin: [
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
  ],
  tech_lead: [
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
  ],
  developer: [
    'read',
    'repos:sync',
    'tasks:write',
    'runs:manage',
    'approvals:request',
    'incidents:write',
    'docs:write',
  ],
  devops: [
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
  ],
  reviewer: [
    'read',
    'repos:sync',
    'approvals:request',
    'approvals:decide',
    'docs:write',
    'audit:read',
  ],
  observer: ['read'],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

/**
 * Independence of review. The account that opened an approval cannot decide it while another active account could:
 * one with `approvals:decide` that can see the approval's project. With a single eligible person (the desktop owner,
 * the er0s owner working alone) that person still decides: decision 0063 wants a person on every risky action, and a
 * gate nobody may open would only push people to work around it.
 */
export function selfApprovalBlocked<U extends { id: string; role: Role; status: string }>(
  requesterUserId: string | undefined,
  deciderUserId: string,
  users: readonly U[],
  canSee: (user: U) => boolean,
): boolean {
  if (!requesterUserId || requesterUserId !== deciderUserId) return false;
  return users.some((u) => u.id !== deciderUserId && u.status === 'active' && hasPermission(u.role, 'approvals:decide') && canSee(u));
}

export function isValidRole(value: unknown): value is Role {
  return typeof value === 'string' && (ALL_ROLES as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Password hashing (hardened scrypt v2: N=32768, r=8, p=1 + v1 backward compat)
// ---------------------------------------------------------------------------

export const SCRYPT_PARAMS = {
  N: 32_768,
  r: 8,
  p: 1,
  keylen: 64,
  maxmem: 64 * 1024 * 1024,
} as const;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, SCRYPT_PARAMS.keylen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.maxmem,
  }).toString('hex');
  return `scrypt:v2:${SCRYPT_PARAMS.N}:${SCRYPT_PARAMS.r}:${SCRYPT_PARAMS.p}:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts[0] !== 'scrypt') return false;
  try {
    if (parts[1] === 'v2' && parts.length === 7) {
      const N = Number(parts[2]);
      const r = Number(parts[3]);
      const p = Number(parts[4]);
      const salt = parts[5];
      const expected = Buffer.from(parts[6], 'hex');
      if (!Number.isInteger(N) || N < 16384 || !Number.isInteger(r) || r < 8 || !Number.isInteger(p) || p < 1) {
        return false;
      }
      const actual = scryptSync(password, salt, expected.length, { N, r, p, maxmem: 128 * 1024 * 1024 });
      return actual.length === expected.length && timingSafeEqual(actual, expected);
    }
    if (parts[1] === 'v1' && parts.length === 4) {
      const salt = parts[2];
      const expected = Buffer.from(parts[3], 'hex');
      const actual = scryptSync(password, salt, expected.length);
      return actual.length === expected.length && timingSafeEqual(actual, expected);
    }
  } catch {
    return false;
  }
  return false;
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = createHash('sha256').update(a).digest();
  const bufB = createHash('sha256').update(b).digest();
  return timingSafeEqual(bufA, bufB);
}

// ---------------------------------------------------------------------------
// Secret Redaction (for logs, errors, and immutable audit trail)
// ---------------------------------------------------------------------------

const REDACTION_PATTERNS: Array<[RegExp, string]> = [
  // PEM-encoded private keys (multiline, before any single-token rule can split them)
  [/-----BEGIN[A-Z ]*PRIVATE KEY-----[\s\S]*?-----END[A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]'],
  // JSON fields that carry credentials verbatim (logs of request/response bodies)
  [
    /(["'](?:password|passwd|secret|token|access_token|accessToken|refresh_token|refreshToken|apiKey|api_key|client_secret|clientSecret|authorization|authHeader)["']\s*:\s*["'])[^"']+(["'])/gi,
    '$1[REDACTED]$2',
  ],
  // Token patterns close with a negative lookahead instead of \b: a trailing
  // word boundary does not exist after '-' or '_', which are part of these
  // alphabets, so the last separator would stay in the clear.
  // Signed JSON Web Tokens
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}(?![A-Za-z0-9_-])/g, '[REDACTED_JWT]'],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [REDACTED]'],
  [/\bBasic\s+[A-Za-z0-9+/=]{8,}/gi, 'Basic [REDACTED]'],
  [/\bghp_[A-Za-z0-9]{16,}(?![A-Za-z0-9])/g, '[REDACTED_GITHUB_TOKEN]'],
  [/\bgithub_pat_[A-Za-z0-9_]{16,}(?![A-Za-z0-9_])/g, '[REDACTED_GITHUB_PAT]'],
  [/\bglpat-[A-Za-z0-9_-]{20,}(?![A-Za-z0-9_-])/g, '[REDACTED_GITLAB_TOKEN]'],
  [/\bnpm_[A-Za-z0-9]{20,}(?![A-Za-z0-9])/g, '[REDACTED_NPM_TOKEN]'],
  [/\bsk-[A-Za-z0-9_-]{16,}(?![A-Za-z0-9_-])/g, '[REDACTED_API_KEY]'],
  [/\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}(?![A-Za-z0-9])/g, '[REDACTED_STRIPE_KEY]'],
  [/\bAIza[0-9A-Za-z_-]{30,}(?![A-Za-z0-9_-])/g, '[REDACTED_GOOGLE_API_KEY]'],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}(?![A-Za-z0-9])/g, '[REDACTED_AWS_ACCESS_KEY]'],
  [/\bxox[baprs]-[A-Za-z0-9_-]{12,}(?![A-Za-z0-9_-])/g, '[REDACTED_SLACK_TOKEN]'],
  [/(\b(?:x-api-key|x-auth-token|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret)\b\s*[:=]\s*["']?)[^\s"',;}&]+/gi, '$1[REDACTED]'],
  [/https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+/gi, '[REDACTED_SLACK_WEBHOOK]'],
  [/autcir-enc:v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+/g, '[REDACTED_SEALED_SECRET]'],
  [/([?&](?:token|api_key|apikey|secret|password|key)=)[^&\s]+/gi, '$1[REDACTED]'],
  [/([?&](?:access_token|refresh_token|auth|auth_token|signature|sig|credential|session|code)=)[^&\s]+/gi, '$1[REDACTED]'],
  [/(https?:\/\/)[^:/\s@]+:[^/\s@]+@/gi, '$1[REDACTED]@'],
];

export function redactSecrets(input: string): string {
  let out = input;
  for (const [pattern, replacement] of REDACTION_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tamper-Evident Audit Hash Chain (SHA-256)
// ---------------------------------------------------------------------------

export function computeAuditHash(
  entry: Omit<AuditEvent, 'entryHash'>,
  prevHash: string,
): string {
  const canonical = JSON.stringify({
    id: entry.id,
    timestamp: entry.timestamp,
    actorUserId: entry.actorUserId,
    actorEmail: entry.actorEmail,
    actorRole: entry.actorRole,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    outcome: entry.outcome,
    details: entry.details,
    prevHash,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

// ---------------------------------------------------------------------------
// Webhook HMAC-SHA256 Verification
// ---------------------------------------------------------------------------

export function verifyHmacSha256Signature(
  rawBody: string | Buffer,
  secret: string,
  signatureHeader: string | undefined,
  prefix = 'sha256=',
): boolean {
  if (!secret || !signatureHeader) return false;
  const trimmed = signatureHeader.trim();
  const hexProvided = prefix ? (trimmed.startsWith(prefix) ? trimmed.slice(prefix.length) : '') : trimmed;
  if (!/^[0-9a-fA-F]{64}$/.test(hexProvided)) return false;
  const expectedHex = createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeEqual(Buffer.from(hexProvided, 'hex'), Buffer.from(expectedHex, 'hex'));
}

// ---------------------------------------------------------------------------
// AES-256-GCM Secret Vault (server-side only; never exposed to renderer)
// ---------------------------------------------------------------------------

let ephemeralKey: Buffer | null = null;
let workspaceKey: string | undefined;
let vaultKeyFilePath: string | null = null;
let loadedFileKey: Buffer | null = null;

export function configureWorkspaceEncryption(key: string): void {
  workspaceKey = key;
}

/**
 * Configures a local persistent vault master key file (mode 0o600) so AES-256-GCM
 * secrets survive server restarts even when AUTCIR_ENCRYPTION_KEY is not exported.
 */
export function configureVaultKeyFile(filePath: string): void {
  vaultKeyFilePath = filePath;
  loadedFileKey = null;
}

export function resetVaultKeyStateForTesting(): void {
  workspaceKey = undefined;
  vaultKeyFilePath = null;
  loadedFileKey = null;
  ephemeralKey = null;
}

function loadOrCreatePersistedVaultKey(filePath: string): Buffer | null {
  try {
    if (existsSync(filePath)) {
      const raw = readFileSync(filePath, 'utf8').trim();
      if (/^[0-9a-fA-F]{64}$/.test(raw)) {
        return Buffer.from(raw, 'hex');
      }
    }
    mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
    const generated = randomBytes(32);
    writeFileSync(filePath, `${generated.toString('hex')}\n`, { encoding: 'utf8', mode: 0o600 });
    try {
      chmodSync(filePath, 0o600);
    } catch {
      // Ignore chmod error on platforms without POSIX modes
    }
    return generated;
  } catch {
    return null;
  }
}

function resolveEncryptionKey(): { key: Buffer; ephemeral: boolean } {
  const raw = workspaceKey ?? process.env.AUTCIR_ENCRYPTION_KEY?.trim();
  if (raw) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return { key: Buffer.from(raw, 'hex'), ephemeral: false };
    }
    const b64 = Buffer.from(raw, 'base64');
    if (b64.length === 32) {
      return { key: b64, ephemeral: false };
    }
    return { key: createHash('sha256').update(raw).digest(), ephemeral: false };
  }
  if (vaultKeyFilePath) {
    if (!loadedFileKey) {
      loadedFileKey = loadOrCreatePersistedVaultKey(vaultKeyFilePath);
    }
    if (loadedFileKey) {
      return { key: loadedFileKey, ephemeral: false };
    }
  }
  if (!ephemeralKey) {
    ephemeralKey = randomBytes(32);
  }
  return { key: ephemeralKey, ephemeral: true };
}

export function isUsingEphemeralEncryptionKey(): boolean {
  return resolveEncryptionKey().ephemeral;
}

export const SESSION_COOKIE_NAME = 'kepler_session';

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function buildSessionCookieHeader(
  token: string | null,
  options?: { secure?: boolean; maxAgeSec?: number },
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token ? encodeURIComponent(token) : ''}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${token ? Math.max(60, options?.maxAgeSec ?? 86_400) : 0}`,
  ];
  if (options?.secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function sealSecret(plaintext: string, aad: string): string {
  const { key } = resolveEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `autcir-enc:v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function unsealSecret(sealed: string, aad: string): string | null {
  const parts = sealed.split(':');
  if (parts.length !== 5 || parts[0] !== 'autcir-enc' || parts[1] !== 'v1') return null;
  try {
    const { key } = resolveEncryptionKey();
    const iv = Buffer.from(parts[2], 'base64url');
    const tag = Buffer.from(parts[3], 'base64url');
    const ciphertext = Buffer.from(parts[4], 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// SSRF, DNS Resolution & Input Validation Guards (IPv4 + IPv6)
// ---------------------------------------------------------------------------

const CLOUD_METADATA_HOSTS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
  'fd00:ec2::254',
]);

export function isCloudMetadataAddress(hostOrIp: string): boolean {
  const clean = hostOrIp.replace(/^\[|\]$/g, '').toLowerCase();
  if (CLOUD_METADATA_HOSTS.has(clean)) return true;
  if (clean.startsWith('169.254.')) return true;
  if (clean.startsWith('::ffff:')) return isCloudMetadataAddress(clean.slice(7));
  return false;
}

/**
 * Bind-host check for host-only capabilities (workspace file editor, shell, PTY).
 * True only when the server is reachable from this machine alone. `0.0.0.0` and
 * `::` are match-any interfaces and must not count as loopback.
 */
export function isLoopbackBindHost(host: string): boolean {
  const clean = host.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (clean === 'localhost' || clean === '::1' || clean === '0:0:0:0:0:0:0:1') return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(clean);
}

export function isPrivateOrLoopbackIp(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (clean === 'localhost' || clean.endsWith('.localhost') || clean.endsWith('.local') || clean.endsWith('.internal')) {
    return true;
  }
  if (clean === '::1' || clean === '::' || clean === '0:0:0:0:0:0:0:1' || clean === '0:0:0:0:0:0:0:0') {
    return true;
  }
  // IPv6 link-local fe80::/10, ULA fc00::/7, multicast ff00::/8
  if (/^fe[89ab][0-9a-f]:/.test(clean) || /^f[cd][0-9a-f]{2}:/.test(clean) || clean.startsWith('ff')) {
    return true;
  }
  // IPv4-mapped IPv6 (both dotted ::ffff:127.0.0.1 and hex ::ffff:7f00:1)
  if (clean.startsWith('::ffff:')) {
    const rest = clean.slice(7);
    if (rest.includes('.')) return isPrivateOrLoopbackIp(rest);
    const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(rest);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      return isPrivateOrLoopbackIp(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
    }
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (!ipv4) return false;
  const octets = [Number(ipv4[1]), Number(ipv4[2]), Number(ipv4[3]), Number(ipv4[4])];
  if (octets.some((o) => o > 255)) return true;
  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

export function validateExternalUrl(
  rawUrl: string,
  options?: { allowPrivate?: boolean },
): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'Invalid URL format' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only http:// and https:// endpoints are permitted' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Credentials embedded in URLs are not permitted' };
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (isCloudMetadataAddress(host)) {
    return { ok: false, error: 'Access to cloud metadata or link-local endpoints is blocked' };
  }
  const allowPrivate = options?.allowPrivate ?? process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true';
  if (!allowPrivate) {
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'HTTPS is required for external endpoints (set AUTCIR_ALLOW_PRIVATE_URLS=true for local self-hosted development)' };
    }
    if (isPrivateOrLoopbackIp(host)) {
      return { ok: false, error: 'Private or loopback network endpoints are blocked by SSRF policy' };
    }
  }
  return { ok: true, url: parsed };
}

/**
 * Validates URL syntax AND resolves DNS records (A + AAAA) to block hostnames
 * pointing to cloud metadata or private/loopback IPv4/IPv6 ranges (DNS rebinding defense).
 */
export async function validateAndResolveExternalUrl(
  rawUrl: string,
  options?: { allowPrivate?: boolean },
): Promise<{ ok: true; url: URL; resolvedIps: string[] } | { ok: false; error: string }> {
  const checked = validateExternalUrl(rawUrl, options);
  if (!checked.ok) return checked;

  const allowPrivate = options?.allowPrivate ?? process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true';
  const host = checked.url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) !== 0) {
    return { ok: true, url: checked.url, resolvedIps: [host] };
  }

  try {
    const records = await lookup(host, { all: true, verbatim: true });
    if (!records.length) {
      return { ok: false, error: `DNS lookup returned no addresses for ${host}` };
    }
    const resolvedIps: string[] = [];
    for (const rec of records) {
      resolvedIps.push(rec.address);
      if (isCloudMetadataAddress(rec.address)) {
        return { ok: false, error: `DNS resolution for ${host} points to a blocked metadata address` };
      }
      if (!allowPrivate && isPrivateOrLoopbackIp(rec.address)) {
        return { ok: false, error: `DNS resolution for ${host} points to a private/loopback address (${rec.address})` };
      }
    }
    return { ok: true, url: checked.url, resolvedIps };
  } catch (err) {
    return {
      ok: false,
      error: `DNS resolution failed for ${host}: ${err instanceof Error ? err.message : 'lookup error'}`,
    };
  }
}

const GITHUB_SLUG_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

export function validateGitHubRepoSlug(slug: string): { owner: string; name: string; fullName: string } | null {
  const trimmed = slug.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  if (!GITHUB_SLUG_RE.test(trimmed)) return null;
  const [owner, name] = trimmed.split('/');
  if (!owner || !name || owner === '.' || owner === '..' || name === '.' || name === '..') return null;
  return { owner, name, fullName: `${owner}/${name}` };
}

export function sanitizeHttpUrl(raw?: string): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return undefined;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Sliding-Window Rate Limiter & Brute-Force Lockout
// ---------------------------------------------------------------------------

interface RateBucket {
  timestamps: number[];
  lockedUntil?: number;
  consecutiveFailures: number;
}

export class RateLimiter {
  private buckets = new Map<string, RateBucket>();

  check(
    key: string,
    maxRequests: number,
    windowMs: number,
    now = Date.now(),
  ): { allowed: boolean; retryAfterSec: number; remaining: number } {
    const bucket = this.buckets.get(key) ?? { timestamps: [], consecutiveFailures: 0 };
    if (bucket.lockedUntil && now < bucket.lockedUntil) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((bucket.lockedUntil - now) / 1000)),
        remaining: 0,
      };
    }
    if (bucket.lockedUntil && now >= bucket.lockedUntil) {
      bucket.lockedUntil = undefined;
      bucket.consecutiveFailures = 0;
    }
    const cutoff = now - windowMs;
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
    if (bucket.timestamps.length >= maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.buckets.set(key, bucket);
      return { allowed: false, retryAfterSec, remaining: 0 };
    }
    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);
    return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, maxRequests - bucket.timestamps.length) };
  }

  recordAuthFailure(key: string, maxFailures = 5, lockoutMs = 15 * 60 * 1000, now = Date.now()): { locked: boolean } {
    const bucket = this.buckets.get(key) ?? { timestamps: [], consecutiveFailures: 0 };
    bucket.consecutiveFailures += 1;
    if (bucket.consecutiveFailures >= maxFailures) {
      bucket.lockedUntil = now + lockoutMs;
      this.buckets.set(key, bucket);
      return { locked: true };
    }
    this.buckets.set(key, bucket);
    return { locked: false };
  }

  resetAuthFailures(key: string): void {
    const bucket = this.buckets.get(key);
    if (bucket) {
      bucket.consecutiveFailures = 0;
      bucket.lockedUntil = undefined;
    }
  }
}

// ---------------------------------------------------------------------------
// Persistent Bearer Session Manager (in-memory hot cache + optional SQLite WAL)
// Tokens are strictly hashed with SHA-256 before persistence — never stored raw.
// ---------------------------------------------------------------------------

export interface ActiveSession {
  token: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

export interface SessionPersistenceStore {
  saveAuthSession(entry: { tokenHash: string; userId: string; createdAt: number; expiresAt: number }): void;
  findAuthSession(tokenHash: string): { userId: string; createdAt: number; expiresAt: number } | null;
  deleteAuthSession(tokenHash: string): void;
  deleteAuthSessionsForUser(userId: string): void;
  pruneExpiredAuthSessions(nowMs?: number): void;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class SessionManager {
  private sessions = new Map<string, ActiveSession>();
  private persistence?: SessionPersistenceStore;

  constructor(persistence?: SessionPersistenceStore) {
    this.persistence = persistence;
    try {
      this.persistence?.pruneExpiredAuthSessions(Date.now());
    } catch {
      // Ignore startup prune errors
    }
  }

  create(userId: string): ActiveSession {
    const now = Date.now();
    const token = randomBytes(32).toString('hex');
    const session: ActiveSession = {
      token,
      userId,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    this.sessions.set(token, session);
    try {
      this.persistence?.saveAuthSession({
        tokenHash: hashSessionToken(token),
        userId,
        createdAt: now,
        expiresAt: session.expiresAt,
      });
    } catch {
      // Fall back gracefully to in-memory session cache
    }
    return session;
  }

  get(token: string): ActiveSession | null {
    const cached = this.sessions.get(token);
    if (cached) {
      if (Date.now() > cached.expiresAt) {
        this.revoke(token);
        return null;
      }
      return cached;
    }
    if (!this.persistence) return null;
    try {
      const tokenHash = hashSessionToken(token);
      const stored = this.persistence.findAuthSession(tokenHash);
      if (!stored) return null;
      if (Date.now() > stored.expiresAt) {
        this.persistence.deleteAuthSession(tokenHash);
        return null;
      }
      const restored: ActiveSession = {
        token,
        userId: stored.userId,
        createdAt: stored.createdAt,
        expiresAt: stored.expiresAt,
      };
      this.sessions.set(token, restored);
      return restored;
    } catch {
      return null;
    }
  }

  revoke(token: string): void {
    this.sessions.delete(token);
    try {
      this.persistence?.deleteAuthSession(hashSessionToken(token));
    } catch {
      // Ignore cleanup errors
    }
  }

  revokeAllForUser(userId: string): void {
    for (const [token, session] of this.sessions.entries()) {
      if (session.userId === userId) this.sessions.delete(token);
    }
    try {
      this.persistence?.deleteAuthSessionsForUser(userId);
    } catch {
      // Ignore cleanup errors
    }
  }
}
