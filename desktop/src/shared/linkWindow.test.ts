import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const HOUR = 3_600_000;
const START = Date.parse('2026-11-14T18:59:00Z');

/** A fresh copy of the window store and the visibility it listens to, at START. */
async function load() {
  vi.resetModules();
  vi.useFakeTimers({ now: START, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  const store = await import('./linkWindow');
  const visibility = await import('./visibility');
  return { ...store, ...visibility };
}

const hour = (at: number) => Math.floor(at / HOUR);

beforeEach(() => vi.useRealTimers());
afterEach(() => vi.useRealTimers());

describe('link window', () => {
  it('moves on when the clock crosses into the next window, and tells subscribers once', async () => {
    const { currentLinkWindow, subscribeLinkWindow } = await load();
    expect(currentLinkWindow()).toBe(hour(START));
    const heard = vi.fn();
    const off = subscribeLinkWindow(heard);
    await vi.advanceTimersByTimeAsync(59_000);
    expect(heard).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(currentLinkWindow()).toBe(hour(START) + 1);
    expect(heard).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(HOUR - 1);
    expect(heard).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(heard).toHaveBeenCalledTimes(2);
    off();
  });

  it('catches up within a minute after the clock jumps, as after a Mac sleeps', async () => {
    const { currentLinkWindow, subscribeLinkWindow } = await load();
    const heard = vi.fn();
    const off = subscribeLinkWindow(heard);
    vi.setSystemTime(START + 3 * HOUR - 30 * 60_000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(currentLinkWindow()).toBe(hour(START) + 3);
    off();
  });

  it('catches up at once when the app comes back to the foreground', async () => {
    const { currentLinkWindow, subscribeLinkWindow, setAppVisible } = await load();
    const heard = vi.fn();
    const off = subscribeLinkWindow(heard);
    setAppVisible(false);
    vi.setSystemTime(START + 2 * HOUR);
    setAppVisible(true);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(currentLinkWindow()).toBe(hour(START + 2 * HOUR));
    off();
  });

  it('never goes back, even if the clock does', async () => {
    const { currentLinkWindow } = await load();
    vi.setSystemTime(START - 5 * HOUR);
    expect(currentLinkWindow()).toBe(hour(START));
  });

  it('asks for fresh links after a media failure at most once a minute', async () => {
    const { currentLinkWindow, refreshLinks, subscribeLinkWindow, RETRY_GAP_MS } = await load();
    const heard = vi.fn();
    const off = subscribeLinkWindow(heard);
    expect(refreshLinks()).toBe(true);
    expect(currentLinkWindow()).toBe(hour(START) + 1);
    expect(refreshLinks()).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
    vi.setSystemTime(START + RETRY_GAP_MS);
    expect(refreshLinks()).toBe(true);
    expect(currentLinkWindow()).toBe(hour(START) + 2);
    expect(heard).toHaveBeenCalledTimes(2);
    off();
  });

  it('stops its timer when nothing listens', async () => {
    const { subscribeLinkWindow } = await load();
    const off = subscribeLinkWindow(() => {});
    expect(vi.getTimerCount()).toBe(1);
    off();
    expect(vi.getTimerCount()).toBe(0);
  });
});
