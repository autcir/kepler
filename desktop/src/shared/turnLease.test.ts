import { describe, expect, it } from 'vitest';
import { TURN_LEASE_MS, turnStalled } from './turnLease';

describe('turnStalled', () => {
  it('is past Convex’s ten-minute action limit, so a run still going is never cut short', () => {
    expect(TURN_LEASE_MS).toBeGreaterThan(10 * 60_000);
  });

  it('holds only for a working reply older than the lease', () => {
    expect(turnStalled({ status: 'working', createdAt: 0 }, TURN_LEASE_MS)).toBe(false);
    expect(turnStalled({ status: 'working', createdAt: 0 }, TURN_LEASE_MS + 1)).toBe(true);
    expect(turnStalled({ status: 'done', createdAt: 0 }, TURN_LEASE_MS * 2)).toBe(false);
    expect(turnStalled({ status: 'error', createdAt: 0 }, TURN_LEASE_MS * 2)).toBe(false);
  });
});
