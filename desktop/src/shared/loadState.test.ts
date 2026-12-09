import { describe, expect, it } from 'vitest';
import { loadState } from './loadState';

describe('loadState', () => {
  it('shows a skeleton while the server is on its way', () => {
    expect(loadState(false, false)).toBe('loading');
  });

  it('replaces the skeleton with the offline state once the server is out of reach', () => {
    expect(loadState(false, true)).toBe('offline');
  });

  it('keeps data that already arrived on screen while offline', () => {
    expect(loadState(true, true)).toBe('ready');
    expect(loadState(true, false)).toBe('ready');
  });
});
