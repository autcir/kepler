// Claim codes: minted by pnpm run setup, kept only as a SHA-256 with the time they were minted, good for an hour and
// for one sign-in (src/shared/claim.ts has the rules and words every app shares).
//
// Setup reaches these through the Convex CLI (npx convex run), never with the code itself: it hashes the code it prints
// and mints with the hash. Unless setup ran with --no-confirm, a sign-in with the code only creates a request
// (pairing.ts redeem), and no session exists until the owner says yes in the setup terminal, which reads the waiting
// requests with `state` and answers each with `decide`. The device holds the request's secret, asks how it stands with
// `request`, and signs in again with the code and the request once it's approved.
import { ConvexError, v } from 'convex/values';
import { CLAIM_EXPIRED, CLAIM_TTL, CONFIRM_TTL, DECLINED, GONE, MAX_WAITING, TIMED_OUT, TOO_MANY, type ClaimWait, type RequestState } from '../src/shared/claim';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';

export const sha256 = async (s: string): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

const hex = (bytes: Uint8Array): string => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/** A typed claim code as setup hashed it: surrounding space and case don't matter. */
export const claimHash = (code: string): Promise<string> => sha256(code.trim().toLowerCase());

/** The unused claim a typed code is, expired or not, or null. */
export async function claimFor(ctx: QueryCtx, code: string): Promise<Doc<'claims'> | null> {
  if (!code.trim()) return null;
  const hash = await claimHash(code);
  const row = await ctx.db.query('claims').withIndex('by_hash', (q) => q.eq('hash', hash)).first();
  return row && !row.usedAt ? row : null;
}

const until = (r: Doc<'claimRequests'>): number => r.at + CONFIRM_TTL;

async function findRequest(ctx: QueryCtx, request: string): Promise<Doc<'claimRequests'> | null> {
  if (!request) return null;
  const hash = await sha256(request);
  return ctx.db.query('claimRequests').withIndex('by_hash', (q) => q.eq('hash', hash)).first();
}

/**
 * Spends a claim on a sign-in, or says why not. A claim that needs the owner's yes answers a first sign-in with a new
 * request to wait on (at most MAX_WAITING wait at once), and is spent only by a sign-in that brings back a request the
 * owner approved. Spending it marks it used and drops its requests, so the code never works again.
 */
export async function spendClaim(
  ctx: MutationCtx,
  claim: Doc<'claims'>,
  from: { device: string; platform: string; request?: string },
): Promise<{ ok: true } | { error: string } | { wait: ClaimWait }> {
  const now = Date.now();
  if (claim.mintedAt + CLAIM_TTL <= now) return { error: CLAIM_EXPIRED };
  if (claim.confirm) {
    if (!from.request) {
      const waiting = (await ctx.db.query('claimRequests').withIndex('by_claim', (q) => q.eq('claimId', claim._id)).collect()).filter((r) => r.state === 'waiting' && until(r) > now);
      if (waiting.length >= MAX_WAITING) return { error: TOO_MANY };
      const request = hex(crypto.getRandomValues(new Uint8Array(32)));
      const check = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
      await ctx.db.insert('claimRequests', { claimId: claim._id, hash: await sha256(request), check, device: from.device, platform: from.platform, at: now, state: 'waiting' });
      return { wait: { kind: 'confirm', request, check, until: now + CONFIRM_TTL } };
    }
    const row = await findRequest(ctx, from.request);
    if (!row || row.claimId !== claim._id) return { error: GONE };
    if (row.state === 'declined') return { error: DECLINED };
    if (row.state === 'waiting') return until(row) > now ? { wait: { kind: 'confirm', request: from.request, check: row.check, until: until(row) } } : { error: TIMED_OUT };
  }
  await ctx.db.patch(claim._id, { usedAt: now });
  for (const r of await ctx.db.query('claimRequests').withIndex('by_claim', (q) => q.eq('claimId', claim._id)).collect()) await ctx.db.delete(r._id);
  return { ok: true };
}

/**
 * A new claim code, from setup: only its SHA-256 arrives. It replaces every earlier one, used or not, and the requests
 * waiting on them. `confirm` false is --no-confirm: the code signs a device in straight away, as before.
 */
export const mint = internalMutation({
  args: { hash: v.string(), confirm: v.boolean() },
  handler: async (ctx, { hash, confirm }): Promise<{ id: Id<'claims'>; mintedAt: number; expiresAt: number; owned: boolean }> => {
    if (!/^[0-9a-f]{64}$/.test(hash)) throw new ConvexError('mint takes the SHA-256 of the claim code, never the code.');
    for (const r of await ctx.db.query('claimRequests').collect()) await ctx.db.delete(r._id);
    for (const c of await ctx.db.query('claims').collect()) await ctx.db.delete(c._id);
    const mintedAt = Date.now();
    const id = await ctx.db.insert('claims', { hash, mintedAt, confirm });
    return { id, mintedAt, expiresAt: mintedAt + CLAIM_TTL, owned: !!(await ctx.db.query('owner').first()) };
  },
});

/** Whether the deployment has an owner yet, so a plain setup knows not to mint a claim code. */
export const deployment = internalQuery({
  args: {},
  handler: async (ctx): Promise<{ owned: boolean }> => ({ owned: !!(await ctx.db.query('owner').first()) }),
});

export interface Waiting {
  id: Id<'claimRequests'>;
  device: string;
  platform: string;
  at: number;
  check: string;
  until: number;
}

/**
 * How a minted claim stands, for the setup terminal: live (with the requests waiting for an answer, oldest first, and
 * whether one it approved hasn't signed in yet), used (and by which device), expired, or replaced by a newer one.
 */
export const state = internalQuery({
  args: { id: v.id('claims') },
  handler: async (ctx, { id }): Promise<{ state: 'live' | 'used' | 'expired' | 'replaced'; expiresAt: number; waiting: Waiting[]; approved: number; usedBy?: { device: string; platform: string } }> => {
    const claim = await ctx.db.get(id);
    if (!claim) return { state: 'replaced', expiresAt: 0, waiting: [], approved: 0 };
    const expiresAt = claim.mintedAt + CLAIM_TTL;
    if (claim.usedAt) {
      const by = await ctx.db.query('signIns').withIndex('by_at', (q) => q.gte('at', claim.usedAt!)).first();
      return { state: 'used', expiresAt, waiting: [], approved: 0, ...(by ? { usedBy: { device: by.device, platform: by.platform } } : {}) };
    }
    const now = Date.now();
    if (expiresAt <= now) return { state: 'expired', expiresAt, waiting: [], approved: 0 };
    const rows = await ctx.db.query('claimRequests').withIndex('by_claim', (q) => q.eq('claimId', id)).collect();
    const waiting = rows
      .filter((r) => r.state === 'waiting' && until(r) > now)
      .sort((a, b) => a.at - b.at)
      .map((r) => ({ id: r._id, device: r.device, platform: r.platform, at: r.at, check: r.check, until: until(r) }));
    return { state: 'live', expiresAt, waiting, approved: rows.filter((r) => r.state === 'approved').length };
  },
});

/** The owner's answer in the setup terminal. Only a request still waiting can be answered; says how it ended up. */
export const decide = internalMutation({
  args: { id: v.id('claimRequests'), approve: v.boolean() },
  handler: async (ctx, { id, approve }): Promise<RequestState> => {
    const row = await ctx.db.get(id);
    if (!row) return 'gone';
    if (row.state !== 'waiting') return row.state;
    if (until(row) <= Date.now()) return 'expired';
    const state = approve ? 'approved' : 'declined';
    await ctx.db.patch(id, { state });
    return state;
  },
});

/** How a device's own request stands; needs no sign-in, only the request secret the device was given. */
export const request = query({
  args: { request: v.string() },
  handler: async (ctx, { request }): Promise<RequestState> => {
    const row = await findRequest(ctx, request);
    if (!row) return 'gone';
    return row.state === 'waiting' && until(row) <= Date.now() ? 'expired' : row.state;
  },
});

/** A device that stopped waiting (Cancel) takes its request back, so setup stops asking about it. */
export const withdraw = mutation({
  args: { request: v.string() },
  handler: async (ctx, { request }): Promise<void> => {
    const row = await findRequest(ctx, request);
    if (row?.state === 'waiting') await ctx.db.delete(row._id);
  },
});
