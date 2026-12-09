// v04 bloom-build's timeline, shared by the Mac and phone loaders, against samples of the v04 reference render.
import { describe, expect, it } from 'vitest';
import { PETAL_LOOP, petalAt, THINKING_LOADER } from './petalLoader';

// [phase, per petal [opacity, scale]] from the reference render's lib.js + v04-bloom-build.js.
const REFERENCE: [number, [number, number][]][] = [
  [0,[[0,0.35],[0,0.35],[0,0.35],[0,0.35],[0,0.35]]],
  [0.05,[[0.376157,0.853998],[0,0.35],[0,0.35],[0,0.35],[0,0.35]]],
  [0.1,[[0.925926,0.977889],[0.019676,0.48635],[0,0.35],[0,0.35],[0,0.35]]],
  [0.15,[[1,0.998285],[0.5,0.897957],[0,0.35],[0,0.35],[0,0.35]]],
  [0.2,[[1,1],[0.980324,0.985537],[0.074074,0.608781],[0,0.35],[0,0.35]]],
  [0.3,[[1,1],[1,1],[1,0.99082],[0.15625,0.711907],[0,0.35]]],
  [0.4,[[1,1],[1,1],[1,1],[1,0.994406],[0.259259,0.793215]]],
  [0.5,[[1,1],[1,1],[1,1],[1,1],[1,0.996778]]],
  [0.62,[[1,1],[1,1],[1,1],[1,1],[1,1]]],
  [0.7,[[0.943869,1.002807],[0.943869,1.002807],[0.943869,1.002807],[0.943869,1.002807],[0.943869,1.002807]]],
  [0.78,[[0.5,1.025],[0.5,1.025],[0.5,1.025],[0.5,1.025],[0.5,1.025]]],
  [0.85,[[0.088812,1.045559],[0.088812,1.045559],[0.088812,1.045559],[0.088812,1.045559],[0.088812,1.045559]]],
  [0.95,[[0,1.05],[0,1.05],[0,1.05],[0,1.05],[0,1.05]]],
];

describe('petal loader timeline (v04 bloom-build)', () => {
  it('is the thinking indicator', () => {
    expect(THINKING_LOADER).toBe('petal');
    expect(PETAL_LOOP).toBe(2.4);
  });

  it('matches the v04 reference render', () => {
    for (const [p, petals] of REFERENCE) {
      petals.forEach(([a, s], i) => {
        const got = petalAt(i, p);
        expect(got.a, `petal ${i} opacity at ${p}`).toBeCloseTo(a, 5);
        expect(got.s, `petal ${i} scale at ${p}`).toBeCloseTo(s, 5);
      });
    }
  });

  it('starts each petal 0.22 s after the last, holds the full bloom to 1.58 s and is gone by 2.16 s', () => {
    const at = (sec: number) => sec / PETAL_LOOP;
    for (let i = 0; i < 5; i++) {
      expect(petalAt(i, at(i * 0.216)).a).toBeCloseTo(0, 9);
      expect(petalAt(i, at(i * 0.216 + 0.02)).a).toBeGreaterThan(0);
      expect(petalAt(i, at(i * 0.216 + 0.48 + 1e-9))).toEqual({ a: 1, s: 1 });
    }
    expect([0, 1, 2, 3, 4].map((i) => petalAt(i, at(1.58)))).toEqual(Array(5).fill({ a: 1, s: 1 }));
    expect([0, 1, 2, 3, 4].every((i) => petalAt(i, at(2.16)).a === 0)).toBe(true);
  });

  it('loops without a visible seam: the last frame and the first are both dark', () => {
    for (let i = 0; i < 5; i++) {
      expect(petalAt(i, 0.9999).a).toBe(0);
      expect(petalAt(i, 1)).toEqual(petalAt(i, 0));
      expect(petalAt(i, -0.25)).toEqual(petalAt(i, 0.75));
    }
  });

  it('holds a still full bloom under reduced motion, whatever the phase', () => {
    for (const p of [0, 0.1, 0.5, 0.8, 0.95]) for (let i = 0; i < 5; i++) expect(petalAt(i, p, true)).toEqual({ a: 1, s: 1 });
  });
});
