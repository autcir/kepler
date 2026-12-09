import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cssToRgb } from './color';
import { color, shadow, type } from './tokens';

const root = resolve(__dirname, '../..');
const css = readFileSync(resolve(root, 'src/renderer/src/styles.css'), 'utf8');

function cssBlock(selector: string): Record<string, string> {
  const start = css.indexOf(selector + '{');
  const body = css.slice(start + selector.length + 1, css.indexOf('\n}', start));
  const vars: Record<string, string> = {};
  for (const m of body.replace(/\/\*[^]*?\*\//g, '').matchAll(/--([\w-]+):([^;]+);/g)) vars[m[1]!] = m[2]!.trim();
  return vars;
}

describe('tokens', () => {
  it('match the Mac CSS variables', () => {
    const dark = cssBlock(':root'), light = cssBlock(':root[data-theme=light]');
    for (const [k, v] of Object.entries(color.mac.dark)) expect([k, dark[k]]).toEqual([k, v]);
    for (const [k, v] of Object.entries(color.mac.light)) expect([k, light[k]]).toEqual([k, v]);
    expect(dark.sans).toBe(type.mac.sans);
    expect(dark.mono).toBe(type.mac.mono);
    expect(dark['sh-card']).toBe(shadow.mac.card);
    expect(dark['sh-pop']).toBe(shadow.mac.pop);
  });

  it('match the Mac body type', () => {
    const body = /\nbody\{[^}]*font:(\d+) (\d+)px\/([\d.]+) var\(--sans\);letter-spacing:([-.\w]+);/.exec(css);
    expect(body?.slice(1)).toEqual([String(type.mac.body.weight), String(type.mac.body.size), String(type.mac.body.lineHeight), type.mac.body.tracking]);
    const brand = /\.brand\{[^}]*font-size:(\d+)px;font-weight:(\d+);letter-spacing:([-.\w]+)\}/.exec(css);
    expect(brand?.slice(1)).toEqual([String(type.mac.brand.size), String(type.mac.brand.weight), type.mac.brand.tracking]);
  });
  it('agree between Mac and phone in dark, role by role', () => {
    const toHex = (v: string) => '#' + cssToRgb(v, [0, 0, 0]).map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
    const m = color.mac.dark, p = color.phone.dark;
    const pairs = { bg: p.bg, panel: p.panel, card: p.card, popover: p.raised, muted: p.muted, text: p.text, 'text-2': p.text2, 'text-3': p.text3, icon: p.icon, acc: p.acc, 'acc-fill': p.accFill, 'on-acc': p.onAcc } as const;
    for (const [k, v] of Object.entries(pairs)) expect([k, toHex(m[k as keyof typeof pairs])]).toEqual([k, v]);
  });
});
