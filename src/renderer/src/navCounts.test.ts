import { describe, expect, it } from 'vitest';
import { countLabel } from './agentsUi';

describe('tab strip counters', () => {
  it('shows nothing at zero and caps at 99+', () => {
    expect(countLabel(0)).toBe('');
    expect(countLabel(1)).toBe('1');
    expect(countLabel(99)).toBe('99');
    expect(countLabel(100)).toBe('99+');
  });

});
