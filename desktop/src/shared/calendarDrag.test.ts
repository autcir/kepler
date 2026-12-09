import { describe, expect, it } from 'vitest';
import { snapEdge, snapMove } from './calendar';

const at = (h: number, m = 0) => h * 60 + m;

describe('snapMove: where a dragged block lands', () => {
  it('snaps to the nearest quarter hour when nothing else is near', () => {
    expect([snapMove(at(9, 7), 60, []), snapMove(at(9, 8), 60, []), snapMove(at(9, 52), 45, [])]).toEqual([at(9), at(9, 15), at(9, 45)]);
  });

  it('stays within the day', () => {
    expect([snapMove(-25, 60, []), snapMove(at(23, 40), 60, []), snapMove(at(23, 40), 25, [])]).toEqual([0, at(23), 1440 - 25]);
  });

  it("lines its start up with another block's end, and its end with another block's start, off the quarter hour", () => {
    const meeting = [at(10, 20), at(11, 5)];
    expect(snapMove(at(11, 3), 60, meeting)).toBe(at(11, 5));
    expect(snapMove(at(9, 18), 60, meeting)).toBe(at(9, 20));
    expect(snapMove(at(10, 19), 30, meeting)).toBe(at(10, 20));
  });

  it('keeps the quarter hour when that is closer than an edge', () => {
    expect(snapMove(at(9, 16), 60, [at(10, 20)])).toBe(at(9, 15));
    expect(snapMove(at(11, 1), 60, [at(11, 5)])).toBe(at(11));
  });

  it('never lines up with an edge that would push it out of the day', () => {
    expect(snapMove(at(23, 2), 60, [at(23, 5)])).toBe(at(23));
  });

  it('only ever moves forward as the pointer moves forward, so the block never jumps back past an edge', () => {
    const edges = [at(10, 20), at(11, 5), at(13, 10), at(13, 50)];
    let last = -1;
    for (let raw = at(8); raw <= at(15); raw += 0.5) {
      const s = snapMove(raw, 50, edges);
      expect(s).toBeGreaterThanOrEqual(last);
      expect(Math.abs(s - raw)).toBeLessThanOrEqual(7.5);
      last = s;
    }
  });
});

describe('snapEdge: where a resized edge lands', () => {
  it('snaps to the quarter hour, or to a closer edge of another block', () => {
    expect(snapEdge(at(10, 18), [at(10, 20)])).toBe(at(10, 20));
    expect(snapEdge(at(10, 16), [at(10, 20)])).toBe(at(10, 15));
    expect(snapEdge(at(10, 16), [])).toBe(at(10, 15));
    expect([snapEdge(-5, []), snapEdge(1450, [])]).toEqual([0, 1440]);
  });
});
