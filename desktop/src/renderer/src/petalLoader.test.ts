// @vitest-environment jsdom
// The working indicator on Mac: v04 bloom-build. Its CSS keyframes must trace the shared timeline (shared/petalLoader.ts)
// that the phone app runs, Reduce Motion must hold a still bloom, and every working spot must show it, not the grid.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { petalAt } from '../../shared/petalLoader';

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const { PetalLoader } = await import('./PetalLoader');
const { AgentMark } = await import('./AgentMark');
const { ChatBadge, ThinkingIcon } = await import('./agentsUi');

let root: Root | null = null;
const render = (el: ReactElement) => {
  root ??= createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root!.render(el));
  return document.body;
};
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

const css = readFileSync(resolve(__dirname, 'PetalLoader.css'), 'utf8');

/** A CSS cubic-bezier at x, by bisection: independent of the shared solver it checks. */
const cubic = ([x1, y1, x2, y2]: number[], x: number): number => {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) (at(x1!, x2!, (lo + hi) / 2) < x ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2));
  return at(y1!, y2!, (lo + hi) / 2);
};
type Stop = { at: number; value: number; ease: number[] | null };
const keyframes = (name: string): Stop[] => {
  const body = css.match(new RegExp('@keyframes ' + name + '\\{((?:[^{}]*\\{[^{}]*\\})*)\\}'))?.[1];
  if (!body) throw new Error('no @keyframes ' + name);
  return [...body.matchAll(/([\d%,.]+)\{([^}]*)\}/g)].flatMap(([, sel, decl]) => {
    const value = Number(decl!.match(/opacity:([\d.]+)/)?.[1] ?? decl!.match(/scale\(([\d.]+)\)/)?.[1]);
    const ease = decl!.match(/animation-timing-function:cubic-bezier\(([^)]*)\)/)?.[1]?.split(',').map(Number) ?? null;
    return sel!.split(',').map((s) => ({ at: parseFloat(s) / 100, value, ease }));
  });
};
const sample = (stops: Stop[], p: number): number => {
  const k = stops.findIndex((s, i) => p >= s.at && p <= (stops[i + 1]?.at ?? 1));
  const a = stops[k]!, b = stops[k + 1] ?? a;
  if (b.at === a.at) return b.value;
  const x = (p - a.at) / (b.at - a.at);
  return a.value + (b.value - a.value) * (a.ease ? cubic(a.ease, x) : x);
};

describe('PetalLoader (Mac)', () => {
  it('draws the five petals live, each grey ghost under its pink petal, in whole pixels', () => {
    const svg = render(createElement(PetalLoader, { size: 14, live: true })).querySelector('svg.pl.live')!;
    expect(svg.getAttribute('width')).toBe('14');
    expect(svg.getAttribute('height')).toBe('14');
    expect(svg.getAttribute('viewBox')).toBe('0 0 16 16');
    expect([...svg.querySelectorAll('path')].map((p) => p.getAttribute('class'))).toEqual(['g', 'p p0', 'g', 'p p1', 'g', 'p p2', 'g', 'p p3', 'g', 'p p4']);
  });

  it('is the grey ghost alone when the run stopped', () => {
    const svg = render(createElement(PetalLoader, { size: 14 })).querySelector('svg.pl')!;
    expect(svg.classList.contains('live')).toBe(false);
    expect(svg.querySelectorAll('path.g')).toHaveLength(5);
    expect(svg.querySelectorAll('path.p')).toHaveLength(0);
  });

  it('colours v04: ghost in the text colour at 0.5, petals in the accent, scaled about the hub', () => {
    expect(css).toContain('.pl .g{fill:currentColor}');
    expect(css).toContain('.pl.live .g{opacity:.5}');
    expect(css).toContain('.pl .p{fill:var(--acc);opacity:0;transform-box:view-box;transform-origin:7.978px 8.296px}');
  });

  it('keyframes trace the shared v04 timeline for every petal', () => {
    for (let i = 0; i < 5; i++) {
      expect(css).toContain('.pl.live .p' + i + '{animation:pl-a' + i + ' 2.4s linear infinite,pl-s' + i + ' 2.4s linear infinite}');
      const fade = keyframes('pl-a' + i), grow = keyframes('pl-s' + i);
      for (let n = 0; n <= 1000; n++) {
        const p = n / 1000, want = petalAt(i, p);
        expect(sample(fade, p), 'petal ' + i + ' opacity at ' + p).toBeCloseTo(want.a, 3);
        if (p < 1) expect(sample(grow, p), 'petal ' + i + ' scale at ' + p).toBeCloseTo(want.s, 3);
      }
    }
  });

  it('holds a still full bloom under Reduce Motion', () => {
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion:reduce){'));
    expect(reduced).toMatch(/^@media \(prefers-reduced-motion:reduce\)\{\.pl\.live \.p\{animation:none;opacity:1;transform:none\}\}/);
    expect(css.indexOf('.pl.live .p4{')).toBeLessThan(css.lastIndexOf('@media (prefers-reduced-motion:reduce)'));
    for (let i = 0; i < 5; i++) expect(petalAt(i, 0.95, true)).toEqual({ a: 1, s: 1 });
  });
});

describe('where it shows', () => {
  it('is the thinking indicator, in chat badges while working and stopped', () => {
    expect(render(createElement(ThinkingIcon, { size: 14, live: true })).querySelector('svg.pl.live')).not.toBeNull();
    expect(render(createElement(ChatBadge, { chat: { state: 'working', need: undefined, unread: false } })).querySelector('.ag-badge svg.pl.live[width="12"]')).not.toBeNull();
    expect(render(createElement(ChatBadge, { chat: { state: 'stale', need: undefined, unread: false } })).querySelector('.ag-badge svg.pl:not(.live)')).not.toBeNull();
    expect(document.querySelector('.ag-grid')).toBeNull();
  });

  it("is yoji Agent's mark while it works, and the pink mark at rest", () => {
    expect(render(createElement(AgentMark, { size: 16, live: true })).querySelector('svg.pl.live.ya-mk')).not.toBeNull();
    const rest = render(createElement(AgentMark, { size: 16 })).querySelector('svg.ya-mk')!;
    expect(rest.classList.contains('pl')).toBe(false);
    expect(rest.querySelectorAll('path.c')).toHaveLength(5);
  });

  it('every working and stopped line uses it, and the grid stays only as the Agents icon', () => {
    const src = (f: string) => readFileSync(resolve(__dirname, f), 'utf8');
    for (const f of ['Agents.tsx', 'Captains.tsx']) expect(src(f), f).not.toMatch(/<GridIcon/);
    expect(src('Sidebar.tsx')).toContain('{anyWorking(agents.chats) ? <ThinkingIcon live /> : <GridIcon />}');
  });

  it("THINKING_LOADER = 'matrix' brings the grid back everywhere", async () => {
    vi.resetModules();
    vi.doMock('../../shared/petalLoader', async (original) => ({ ...(await original<typeof import('../../shared/petalLoader')>()), THINKING_LOADER: 'matrix' }));
    const ui = await import('./agentsUi');
    const mark = await import('./AgentMark');
    expect(render(createElement(ui.ThinkingIcon, { size: 14, live: true })).querySelector('svg.ag-grid.live')).not.toBeNull();
    expect(render(createElement(mark.AgentMark, { size: 16, live: true })).querySelector('svg.ya-mk.live:not(.pl) path.c')).not.toBeNull();
    vi.doUnmock('../../shared/petalLoader');
  });
});
