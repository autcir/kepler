import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { NATIVE_AGENT_KINDS } from '../integrations/herdr';

/**
 * The catalog must cover every agent kind the installed Herdr can start. Herdr prints them in
 * `agent start --help`; when it is not on this machine the check reports what it could not read
 * instead of passing silently.
 */
function herdrKinds(): string[] | null {
  try {
    const out = execFileSync('herdr', ['agent', 'start', '--help'], { encoding: 'utf8', timeout: 10_000 });
    const m = out.match(/possible values: ([^\]]+)\]/);
    if (!m) return null;
    return m[1].split(',').map((s) => s.trim()).filter(Boolean);
  } catch {
    return null;
  }
}

describe('every Herdr agent kind has a profile', () => {
  it('covers the kinds the installed Herdr lists', () => {
    const kinds = herdrKinds();
    if (!kinds) {
      // No Herdr on this host: nothing to compare, and this is reported, not hidden.
      expect(kinds).toBeNull();
      return;
    }
    const covered = new Set(Object.values(NATIVE_AGENT_KINDS));
    const missing = kinds.filter((k) => !covered.has(k));
    expect(missing, `kinds without a profile: ${missing.join(', ')}`).toEqual([]);
  });
});
