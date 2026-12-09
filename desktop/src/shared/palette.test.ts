// The tag palette: every tag color shares one lightness and chroma, and block tones are mixed
// in OKLab so a fill keeps its bar's hue (mixing in OKLCH drags it toward the grays' 286°).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hueDistance, mixOklab, parseOklch, toOklab, toOklch } from './color';
import { DEFAULT_TAGS, NEUTRAL } from './types';

const root = join(__dirname, '..', '..');
const css = readFileSync(join(root, 'src/renderer/src/styles.css'), 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:(oklch\\([^)]*\\))`))![1];
const panel = toOklab(parseOklch(token('panel'))!);
const black = { l: 0, a: 0, b: 0 };

/** The percentage of var(--c) a CSS rule mixes into var(--panel), read from the stylesheet. */
const mixPercent = (selector: string): number => {
  const rule = css.match(new RegExp(`(?:^|\\})${selector.replace(/\./g, '\\.')}\\{[^}]*background:color-mix\\(in (\\w+),var\\(--c\\) (\\d+)%,var\\(--panel\\)\\)`, 'm'));
  expect(rule, `${selector} fill`).not.toBeNull();
  expect(rule![1], `${selector} mixes in`).toBe('oklab');
  return +rule![2] / 100;
};

const bars = [...DEFAULT_TAGS.map((t) => [t.name, t.color] as const), ['untagged', NEUTRAL] as const];

describe('calendar palette', () => {
  it('every block bar has the same lightness and chroma', () => {
    const lc = bars.map(([, c]) => parseOklch(c)!);
    for (const c of lc) {
      expect(c.l).toBeCloseTo(lc[0].l, 6);
      expect(c.c).toBeCloseTo(lc[0].c, 6);
    }
    expect(lc[0]).toMatchObject({ l: 0.7, c: 0.14 });
  });

  it('every non-done fill keeps its bar hue (within 3°)', () => {
    const fills = { normal: mixPercent('.blk'), hover: mixPercent('.blk:hover'), drop: mixPercent('.blk.drop'), allDay: mixPercent('.adc') };
    expect(fills.normal).toBe(0.3);
    for (const [name, color] of bars) {
      const bar = parseOklch(color)!, c = toOklab(bar);
      for (const [state, p] of Object.entries(fills)) {
        const fill = toOklch(mixOklab(c, panel, p));
        expect(hueDistance(fill.h, bar.h), `${name} ${state} fill hue`).toBeLessThan(3);
      }
      // Selected and new blocks: the color 8% toward black keeps the hue exactly.
      expect(hueDistance(toOklch(mixOklab(c, black, 0.92)).h, bar.h)).toBeLessThan(0.01);
    }
  });

  it('mixing in OKLCH would have failed this test', () => {
    const web = parseOklch(DEFAULT_TAGS[0].color)!, gray = parseOklch(token('panel'))!;
    // OKLCH interpolates hue along the shorter arc between 240° and the gray's 286°.
    const oklchHue = web.h + (gray.h - web.h) * 0.7;
    expect(hueDistance(oklchHue, web.h)).toBeGreaterThan(3);
  });

  it('nothing in the app mixes colors in OKLCH', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(css|ts|tsx|html)$/.test(f) && !f.endsWith('.test.ts')) files.push(p);
      }
    };
    walk(join(root, 'src'));
    walk(join(root, 'convex'));
    const offenders = files.filter((f) => /in oklch/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('the selected block uses the color 8% darker in OKLab', () => {
    expect(css).toContain('.blk.sel,.blk.lift,.blk.new{background:color-mix(in oklab,var(--c),black 8%)');
    expect(css).toContain('.adc.sel{background:color-mix(in oklab,var(--c),black 8%)');
  });
});
