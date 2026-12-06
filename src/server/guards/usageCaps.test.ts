import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { isCustomerNode, launchCapReason, readClaudeUsage, type ClaudeUsage } from './usageCaps';

const root = mkdtempSync(join(tmpdir(), 'kepler-usage-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const NOW = Date.parse('2026-12-06T16:15:00Z');
const usage = (over: Partial<ClaudeUsage> = {}): ClaudeUsage => ({ account: 'customer', weekPct: 20, fiveHourPct: 30, updatedAt: '2026-12-06T16:10:00Z', ...over });
const check = (over: Partial<Parameters<typeof launchCapReason>[0]> = {}) =>
  launchCapReason({ usage: usage(), customer: true, liveClaudeSessions: 0, model: 'sonnet', nowMs: NOW, ...over });

describe('G-TETTI: caps on the customer plan', () => {
  it('stops the 6/12 case: the 5-hour window at 92% and a ninth Opus session', () => {
    expect(check({ usage: usage({ fiveHourPct: 92 }), model: 'opus', liveClaudeSessions: 8 })).toContain('5-hour');
  });

  it('stops before the ceiling, not after it', () => {
    expect(check({ usage: usage({ fiveHourPct: 80 }) })).toContain('5-hour');
    expect(check({ usage: usage({ weekPct: 85 }) })).toContain('week');
    expect(check({ usage: usage({ weekPct: 79, fiveHourPct: 79 }) })).toBeUndefined();
  });

  it('allows two Sonnet sessions and refuses the third', () => {
    expect(check({ liveClaudeSessions: 1 })).toBeUndefined();
    expect(check({ liveClaudeSessions: 2 })).toContain('limit 2');
  });

  it('refuses a model other than Sonnet on a customer plan', () => {
    expect(check({ model: 'opus' })).toContain('Sonnet only');
    expect(check({ model: 'claude-sonnet-5-5' })).toBeUndefined();
  });

  it('refuses to launch on a customer plan without a fresh reading', () => {
    expect(check({ usage: undefined })).toContain('cannot be read');
    expect(check({ usage: usage({ updatedAt: '2026-12-06T15:00:00Z' }) })).toContain('older than 15 minutes');
  });

  it('does not limit the owner plan below the ceiling and does not block it without a reading', () => {
    expect(check({ usage: usage({ account: 'owner' }), customer: false, liveClaudeSessions: 6, model: 'opus' })).toBeUndefined();
    expect(check({ usage: undefined, customer: false })).toBeUndefined();
  });

  it('applies the ceiling to the owner plan too', () => {
    expect(check({ usage: usage({ account: 'owner', weekPct: 90 }), customer: false })).toContain('week');
  });
});

describe('usage file and node flag', () => {
  it('reads a valid file and rejects malformed ones', () => {
    const good = join(root, 'good.json');
    writeFileSync(good, JSON.stringify(usage()));
    expect(readClaudeUsage(good)?.fiveHourPct).toBe(30);
    for (const [name, body] of [['bad1.json', '{'], ['bad2.json', JSON.stringify({ weekPct: 'x' })], ['bad3.json', JSON.stringify(usage({ weekPct: 140 }))]]) {
      const path = join(root, name);
      writeFileSync(path, body);
      expect(readClaudeUsage(path)).toBeUndefined();
    }
    expect(readClaudeUsage(join(root, 'missing.json'))).toBeUndefined();
  });

  it('knows a customer node from the environment', () => {
    expect(isCustomerNode({ KEPLER_CUSTOMER_NODE: '1' })).toBe(true);
    expect(isCustomerNode({})).toBe(false);
  });
});
