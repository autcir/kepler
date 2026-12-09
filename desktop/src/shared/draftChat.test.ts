import { describe, expect, it } from 'vitest';
import { chatTitle } from './draftChat';

describe('a new chat’s title', () => {
  it('is the first line you wrote, cut to a row', () => {
    expect(chatTitle('\n  Fix   the login test \nIt fails on CI')).toBe('Fix the login test');
    expect(chatTitle('   ')).toBe('New chat');
    const long = chatTitle('word '.repeat(30));
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith('…')).toBe(true);
  });
});
