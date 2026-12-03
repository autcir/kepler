import { describe, expect, it } from 'vitest';
import { byStartThenLongest, layoutDay, layoutTogether, placeAt, type Span } from './layout';

const b = (start: number, end: number, id = `${start}-${end}`) => ({ id, start, end });
const lay = (bs: (Span & { id: string })[]) => layoutDay([...bs].sort(byStartThenLongest));

describe('layoutDay', () => {
  it('gives blocks that do not overlap the full column', () => {
    const r = lay([b(600, 660), b(720, 780)]);
    expect(r.map((p) => p.depth)).toEqual([0, 0]);
    expect(r.every((p) => !p.casc)).toBe(true);
    expect(r[0].left).toBe('calc(2px + (100% - 6px) * 0.0000)');
    expect(r[0].width).toBe('calc((100% - 6px) / 1 - 0px)');
  });

  it('cascades a block that starts 30 minutes or more into another', () => {
    const r = lay([b(540, 720, 'long'), b(600, 660, 'inner')]);
    const inner = r.find((p) => p.b.id === 'inner')!;
    expect(inner.depth).toBe(1);
    expect(inner.casc).toBe(true);
    expect(inner.left).toBe('calc(16px + (100% - 20px) * 0.0000)');
    expect(inner.width).toBe('calc((100% - 20px) / 1 - 0px)');
  });

  it('puts blocks that start within 30 minutes of each other side by side', () => {
    const r = lay([b(600, 720, 'a'), b(615, 690, 'b')]);
    expect(r.map((p) => p.depth)).toEqual([0, 0]);
    expect(r[0].left).toBe('calc(2px + (100% - 6px) * 0.0000)');
    expect(r[1].left).toBe('calc(2px + (100% - 6px) * 0.5000)');
    expect(r[0].width).toBe('calc((100% - 6px) / 2 - 2px)');
    expect([r[0].casc, r[1].casc]).toEqual([false, true]);
  });

  it('cascades deeper for each level of overlap', () => {
    const r = lay([b(480, 900, 'a'), b(540, 840, 'b'), b(600, 780, 'c')]);
    expect(r.map((p) => [p.b.id, p.depth])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);
    expect(r[2].left).toBe('calc(30px + (100% - 34px) * 0.0000)');
  });

  it('a side-by-side group shares its depth', () => {
    const r = lay([b(480, 900, 'a'), b(600, 720, 'b'), b(610, 700, 'c')]);
    const byId = Object.fromEntries(r.map((p) => [p.b.id, p]));
    expect(byId.b.depth).toBe(1);
    expect(byId.c.depth).toBe(1);
    expect(byId.c.left).toBe('calc(16px + (100% - 20px) * 0.5000)');
  });

  it('sorts by start time, longest first on ties', () => {
    expect([b(600, 660), b(540, 600), b(600, 720)].sort(byStartThenLongest).map((x) => x.id)).toEqual(['540-600', '600-720', '600-660']);
  });
});

describe('placeAt', () => {
  it('matches the CSS placement in points', () => {
    const [a, c] = lay([b(600, 720, 'a'), b(610, 700, 'c')]);
    expect(placeAt(a, 106)).toEqual({ left: 2, width: 48 });
    expect(placeAt(c, 106)).toEqual({ left: 52, width: 48 });
    const [, inner] = lay([b(540, 720), b(600, 660)]);
    expect(placeAt(inner, 100, 10)).toEqual({ left: 12, width: 84 });
  });
});

describe('layoutTogether', () => {
  const k = (start: number, end: number, id: string, ev = false) => ({ id, start, end, ev });
  const lay2 = (bs: ReturnType<typeof k>[]) => Object.fromEntries(layoutTogether([...bs].sort(byStartThenLongest), (x) => x.ev).map((p) => [p.b.id, p]));

  it('puts a long session beside the Google events it overlaps, in columns', () => {
    const r = lay2([k(540, 720, 'session'), k(600, 660, 'standup', true), k(660, 720, 'lunch', true)]);
    expect([r.session.i, r.standup.i, r.lunch.i]).toEqual([0, 1, 1]);
    expect([r.session.n, r.standup.n, r.lunch.n]).toEqual([2, 2, 2]);
    expect(r.session.left).toBe('calc(2px + (100% - 6px) * 0.0000)');
    expect(r.session.width).toBe('calc((100% - 6px) * 0.5000 - 2px)');
    expect(r.standup.left).toBe('calc(2px + (100% - 6px) * 0.5000)');
    expect(Object.values(r).every((p) => p.depth === 0 && !p.casc)).toBe(true);
  });

  it('widens a block into columns that stay free for its whole length', () => {
    const r = lay2([k(540, 720, 'session'), k(540, 600, 'a', true), k(545, 600, 'b', true), k(600, 660, 'c', true)]);
    expect([r.session.i, r.a.i, r.b.i, r.c.i]).toEqual([0, 1, 2, 1]);
    expect([r.session.span, r.a.span, r.b.span, r.c.span]).toEqual([1, 1, 1, 2]);
    expect(r.c.width).toBe('calc((100% - 6px) * 0.6667 - 2px)');
  });

  it('keeps the cascade for overlaps of one kind and the full width for blocks that overlap nothing', () => {
    const r = lay2([k(480, 540, 'early', true), k(600, 780, 'long'), k(660, 720, 'inner'), k(840, 900, 'late', true)]);
    expect(r.inner.depth).toBe(1);
    expect(r.inner.left).toBe(layoutDay([b(600, 780), b(660, 720)])[1].left);
    expect([r.early.n, r.early.width, r.late.width]).toEqual([1, 'calc((100% - 6px) / 1 - 0px)', 'calc((100% - 6px) / 1 - 0px)']);
  });

  it('starts a new cluster once everything before has ended', () => {
    const r = lay2([k(540, 600, 'one'), k(540, 600, 'ev', true), k(600, 660, 'two')]);
    expect([r.one.n, r.ev.n, r.two.n]).toEqual([2, 2, 1]);
  });

  it('places a widened block in points', () => {
    const at = placeAt({ depth: 0, i: 1, n: 3, span: 2 }, 106);
    expect(at.left).toBeCloseTo(35.333, 3);
    expect(at.width).toBeCloseTo(64.667, 3);
  });
});
