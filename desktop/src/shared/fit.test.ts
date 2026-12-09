import { describe, expect, it } from 'vitest';
import { containRect } from './fit';

describe('where a lightbox picture sits, for its edge', () => {
  it('fits a wide frame to the width of a tall phone page, centred top to bottom', () => {
    expect(containRect({ width: 3840, height: 2160 }, { width: 393, height: 852 })).toEqual({ x: 0, y: (852 - 221.0625) / 2, width: 393, height: 221.0625 });
  });

  it('fits a tall picture to the height of a wide page, centred side to side', () => {
    expect(containRect({ width: 1000, height: 2000 }, { width: 800, height: 500 })).toEqual({ x: 275, y: 0, width: 250, height: 500 });
  });

  it('scales a small picture up to the page, as contain does', () => {
    expect(containRect({ width: 100, height: 50 }, { width: 400, height: 400 })).toEqual({ x: 0, y: 100, width: 400, height: 200 });
  });

  it('has no edge before the size is known', () => {
    expect(containRect({ width: 0, height: 0 }, { width: 393, height: 852 })).toBeNull();
    expect(containRect({ width: 3840, height: 2160 }, { width: 0, height: 852 })).toBeNull();
  });
});
