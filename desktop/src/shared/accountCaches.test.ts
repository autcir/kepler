import { describe, expect, it } from 'vitest';
import { forgetAccountCaches, perAccount } from './accountCaches';

describe('accountCaches', () => {
  it('empties every cache an account filled when another opens, even when one of them fails', () => {
    const threads = perAccount(new Map([['item-a', ['hello from A']]]));
    const people = perAccount(new Set(['U-a']));
    const broken = perAccount({ clear: () => { throw new Error('busy'); } });
    expect(broken).toBeDefined();
    forgetAccountCaches();
    expect(threads.size).toBe(0);
    expect(people.size).toBe(0);
  });
});
