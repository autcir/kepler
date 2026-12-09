// GitHub's Windows runners stall at times, slowing every process at once for a minute or more. Tests that take about a
// second there have taken 38 s and 92 s during a stall. So on Windows CI every test and hook gets at least
// TIMEOUT_FLOOR. Everywhere else, vitest's defaults and each test's own timeout stand unchanged.
export const TIMEOUT_FLOOR = process.platform === 'win32' && process.env.CI ? 300_000 : 0;

/** A slow test's own timeout, raised to TIMEOUT_FLOOR where that is longer. Give every explicit test timeout through it. */
export const slow = (ms: number) => Math.max(ms, TIMEOUT_FLOOR);
