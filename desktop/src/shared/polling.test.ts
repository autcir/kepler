import { describe, expect, it } from 'vitest';
import { captainPollMs, captainsRefreshDue, CAPTAINS_REFRESH, landingSend } from './captains';
import { isAppVisible, setAppVisible, subscribeAppVisible } from './visibility';

describe('client polling', () => {
  it('rereads an open Captain only while it is on screen, faster while it works', () => {
    expect(captainPollMs(true, true)).toBe(6_000);
    expect(captainPollMs(true, false)).toBe(20_000);
    expect(captainPollMs(false, true)).toBeNull();
  });

  it('rereads the Captains list only on screen, once across the views that ask', () => {
    expect(captainsRefreshDue(false, 100_000, 0)).toBe(false);
    expect(captainsRefreshDue(true, 100_000, 0)).toBe(true);
    expect(captainsRefreshDue(true, 100_000, 100_000 - 2_000)).toBe(false);
    expect(captainsRefreshDue(true, 100_000, 100_000 - CAPTAINS_REFRESH + 500)).toBe(true);
  });

  it('waits for the newest send that went out', () => {
    const p = (key: string, sent: boolean) => ({ key, sent, text: key, at: 0, before: [] });
    expect(landingSend([])).toBeNull();
    expect(landingSend([p('a', false)])).toBeNull();
    expect(landingSend([p('a', true), p('b', true), p('c', false)])?.key).toBe('b');
  });

  it('tells the polling loops when the app hides and shows', () => {
    const seen: boolean[] = [];
    const off = subscribeAppVisible(() => seen.push(isAppVisible()));
    setAppVisible(false);
    setAppVisible(false);
    setAppVisible(true);
    off();
    setAppVisible(false);
    setAppVisible(true);
    expect(seen).toEqual([false, true]);
  });
});
