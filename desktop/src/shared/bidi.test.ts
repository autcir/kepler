import { describe, expect, it } from 'vitest';
import { isRtl } from './bidi';

describe('isRtl', () => {
  it('reads the direction from the first letter, past digits, punctuation and emoji', () => {
    expect(isRtl('مرحبا بالعالم! هل انتهى البناء؟')).toBe(true);
    expect(isRtl('שלום עולם')).toBe(true);
    expect(isRtl('1241 — 🎉 «שלום»')).toBe(true);
    expect(isRtl('PR #300 שלום')).toBe(false);
    expect(isRtl('Hello שלום')).toBe(false);
    expect(isRtl('Привет')).toBe(false);
    expect(isRtl('123 !?')).toBe(false);
    expect(isRtl('')).toBe(false);
  });
});
