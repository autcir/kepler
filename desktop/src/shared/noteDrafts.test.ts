import { describe, expect, it } from 'vitest';
import { noteBases, restoreNote } from './noteDrafts';

describe('task description drafts', () => {
  it('clears a draft the server already has', () => {
    expect(restoreNote({ notes: 'b', from: ['a'], at: 1 }, 'b')).toBe('clear');
  });

  it('saves a draft typed over what the server still holds', () => {
    expect(restoreNote({ notes: 'b', from: ['a'], at: 1 }, 'a')).toBe('apply');
  });

  it('saves a draft when an earlier send from it reached the server before the app ended', () => {
    expect(restoreNote({ notes: 'abc', from: ['a', 'ab'], at: 1 }, 'ab')).toBe('apply');
  });

  it('asks when the description changed somewhere else as well', () => {
    expect(restoreNote({ notes: 'b', from: ['a'], at: 1 }, 'changed on the Mac')).toBe('conflict');
  });

  it('remembers what was sent since the last confirmed description, a few at most', () => {
    expect(noteBases(['a'], 'ab')).toEqual(['a', 'ab']);
    expect(noteBases(['a', 'ab'], 'ab')).toEqual(['a', 'ab']);
    expect(noteBases(['a', 'b', 'c', 'd'], 'e')).toEqual(['b', 'c', 'd', 'e']);
  });
});
