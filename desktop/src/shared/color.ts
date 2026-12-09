// Just enough OKLCH/OKLab math for the menu bar icon and the palette test.
// Colors are always mixed in OKLab: Capy's grays carry a faint hue, and mixing in OKLCH
// drags every fill toward it.

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

export interface Oklab {
  l: number;
  a: number;
  b: number;
}

/** Parses `oklch(70% .14 240)` (an alpha after `/` is ignored). */
export function parseOklch(s: string): Oklch | null {
  const m = s.trim().match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*[\d.]+%?\s*)?\)$/i);
  if (!m) return null;
  return { l: m[2] ? parseFloat(m[1]) / 100 : parseFloat(m[1]), c: parseFloat(m[3]), h: parseFloat(m[4]) };
}

export const toOklab = ({ l, c, h }: Oklch): Oklab => ({
  l,
  a: c * Math.cos((h * Math.PI) / 180),
  b: c * Math.sin((h * Math.PI) / 180),
});

export const toOklch = ({ l, a, b }: Oklab): Oklch => ({
  l,
  c: Math.hypot(a, b),
  h: (((Math.atan2(b, a) * 180) / Math.PI) % 360 + 360) % 360,
});

/** `color-mix(in oklab, x p, y)`, with p from 0 to 1. */
export const mixOklab = (x: Oklab, y: Oklab, p: number): Oklab => ({
  l: x.l * p + y.l * (1 - p),
  a: x.a * p + y.a * (1 - p),
  b: x.b * p + y.b * (1 - p),
});

/** Smallest angle between two hues, in degrees. */
export const hueDistance = (h1: number, h2: number): number => {
  const d = Math.abs(h1 - h2) % 360;
  return d > 180 ? 360 - d : d;
};

const encode = (x: number): number => {
  const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(1, v)) * 255);
};

export function oklabToRgb({ l, a, b }: Oklab): [number, number, number] {
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    encode(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    encode(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    encode(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
  ];
}

/** sRGB bytes for an `oklch(…)` or `#rrggbb` color; anything else falls back. */
export function cssToRgb(color: string, fallback: [number, number, number] = [239, 90, 96]): [number, number, number] {
  const hex = color.trim().match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const o = parseOklch(color);
  return o ? oklabToRgb(toOklab(o)) : fallback;
}
