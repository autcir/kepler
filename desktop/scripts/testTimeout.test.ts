import { describe, expect, it } from 'vitest';
import { slow, TIMEOUT_FLOOR } from './testTimeout';

describe('test timeouts', () => {
  it('gives every test at least the floor on Windows CI, and vitest\'s 5 s default elsewhere', ({ task }) => {
    expect(task.timeout).toBe(TIMEOUT_FLOOR || 5_000);
    expect(TIMEOUT_FLOOR).toBe(process.platform === 'win32' && process.env.CI ? 300_000 : 0);
  });

  it('raises a slow test\'s own timeout to the floor and never lowers it', { timeout: slow(30_000) }, ({ task }) => {
    expect(task.timeout).toBe(Math.max(30_000, TIMEOUT_FLOOR));
    expect(slow(300_000)).toBe(300_000);
  });
});
