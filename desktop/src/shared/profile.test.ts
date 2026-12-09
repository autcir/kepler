import { describe, expect, it } from 'vitest';
import { callName, initials, PROFILE_PREFS, PROFILE_VALID } from './profile';

describe('profile', () => {
  it('calls you by your first name, or "the user" without one', () => {
    expect(callName('Ada Lovelace')).toBe('Ada');
    expect(callName('  Grace  ')).toBe('Grace');
    expect(callName('')).toBe('the user');
    expect(callName(undefined)).toBe('the user');
  });

  it('draws first and last initials', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('Ada King Lovelace')).toBe('AL');
    expect(initials('grace')).toBe('G');
    expect(initials('Émile — Zola')).toBe('ÉZ');
    expect(initials('  ')).toBe('?');
  });

  it('stores small image data URLs or nothing as the photo', () => {
    const photo = PROFILE_VALID[PROFILE_PREFS.photo];
    expect(photo('')).toBe(true);
    expect(photo('data:image/webp;base64,UklGRg==')).toBe(true);
    expect(photo('data:image/gif;base64,R0lGOD==')).toBe(false);
    expect(photo('javascript:alert(1)')).toBe(false);
    expect(PROFILE_VALID[PROFILE_PREFS.name]('x'.repeat(60))).toBe(true);
    expect(PROFILE_VALID[PROFILE_PREFS.name]('x'.repeat(61))).toBe(false);
  });
});
