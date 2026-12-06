import { describe, expect, it } from 'vitest';
import { SESSION_IDLE_MS, takeCensus, type StoredSession } from './sessionCensus';

const NOW = Date.parse('2026-12-06T17:00:00Z');
const MIN = 60_000;
const stored = (over: Partial<StoredSession>): StoredSession => ({
  id: 'hsess-1',
  paneId: 'w1:p1',
  state: 'running',
  workingDirectory: '/w/one',
  createdAt: new Date(NOW - 90 * MIN).toISOString(),
  ...over,
});
const touched = (minutesAgo: number) => () => NOW - minutesAgo * MIN;

describe('G-SESSIONI: live sessions are counted at the source', () => {
  it('counts the panes Herdr has, not the stored list, and flags the pane nobody sees (6/12: 12 invisible sessions)', () => {
    const census = takeCensus({
      stored: [stored({})],
      native: [{ paneId: 'w1:p1' }, { paneId: 'w1:p2' }, { paneId: 'w1:p3' }],
      nowMs: NOW,
      lastTouchMs: touched(1),
    });
    expect(census.liveAtSource).toBe(3);
    expect(census.liveInStore).toBe(1);
    expect(census.issues.filter((i) => i.kind === 'invisible').map((i) => i.paneId)).toEqual(['w1:p2', 'w1:p3']);
  });

  it('flags a finished session whose pane is still alive (sessions closed in the panel stayed alive)', () => {
    const census = takeCensus({ stored: [stored({ state: 'completed' })], native: [{ paneId: 'w1:p1' }], nowMs: NOW, lastTouchMs: touched(1) });
    expect(census.issues.map((i) => i.kind)).toEqual(['finished_still_open']);
  });

  it('flags a listed-running session whose pane is gone', () => {
    const census = takeCensus({ stored: [stored({})], native: [], nowMs: NOW, lastTouchMs: touched(1) });
    expect(census.issues.map((i) => i.kind)).toEqual(['ghost']);
    expect(census.liveAtSource).toBe(0);
  });

  it('warns when a live session touched no file for 20 minutes, and not before', () => {
    const base = { stored: [stored({})], native: [{ paneId: 'w1:p1' }], nowMs: NOW };
    expect(takeCensus({ ...base, lastTouchMs: touched(19) }).issues).toEqual([]);
    const late = takeCensus({ ...base, lastTouchMs: touched(21) });
    expect(late.issues.map((i) => i.kind)).toEqual(['idle']);
    expect(late.issues[0].message).toContain('21 minutes');
  });

  it('counts the 20 minutes from the start of a session that has touched nothing yet', () => {
    const fresh = stored({ createdAt: new Date(NOW - 5 * MIN).toISOString() });
    expect(takeCensus({ stored: [fresh], native: [{ paneId: 'w1:p1' }], nowMs: NOW, lastTouchMs: () => NOW - 300 * MIN }).issues).toEqual([]);
  });

  it('does not call a session idle when its last touch cannot be read', () => {
    expect(takeCensus({ stored: [stored({})], native: [{ paneId: 'w1:p1' }], nowMs: NOW, lastTouchMs: () => undefined }).issues).toEqual([]);
  });

  it('passes the legitimate case: every pane matches a live session that is working', () => {
    const census = takeCensus({ stored: [stored({})], native: [{ paneId: 'w1:p1' }], nowMs: NOW, lastTouchMs: touched(2), idleMs: SESSION_IDLE_MS });
    expect(census.issues).toEqual([]);
    expect(census.liveAtSource).toBe(1);
  });
});
