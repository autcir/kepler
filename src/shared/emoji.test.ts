import { describe, expect, it } from 'vitest';
import { customParts } from './emoji';

describe('customParts', () => {
  it('splits out custom emoji and leaves unknown codes as text', () => {
    const custom = { 'rocket-intensifies': 'https://emoji/r.gif' };
    expect(customParts('have fun :rocket-intensifies: at 10:30 :nope:', custom)).toEqual(['have fun ', 'rocket-intensifies', ' at 10:30 :nope:']);
    expect(customParts(':rocket-intensifies::rocket-intensifies:', custom)).toEqual(['', 'rocket-intensifies', '', 'rocket-intensifies', '']);
    expect(customParts('plain', custom)).toEqual(['plain']);
  });

  it('finds custom emoji whose names hold non-ASCII letters', () => {
    const custom = { jä: 'https://emoji/ja.png', 'ねこ': 'https://emoji/neko.png' };
    expect(customParts('nice :jä: and :ねこ: but :jö:', custom)).toEqual(['nice ', 'jä', ' and ', 'ねこ', ' but :jö:']);
  });
});
