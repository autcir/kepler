import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const saved = vi.hoisted(() => {
  const saved = new Map<string, string>([['yoji.display', JSON.stringify({ sideHidden: true })]]);
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) } as Storage;
  return saved;
});
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useSyncExternalStore: (subscribe: () => () => void, get: () => unknown) => react.useSyncExternalStore(subscribe, get, get) };
});

import { railCursor, settleWidth, sideFade, sideLimits } from './SideRail';
import { pickStep } from './sideFit';
import { getUI, setUI, toggleSidebar } from './store';
import { Tabs } from './Tabs';

const tabBar = (sidebarHidden: boolean) => renderToStaticMarkup(createElement(Tabs, { onNavigate: () => undefined, sidebarHidden, onToggleSidebar: () => undefined }));

describe('sidebar toggle', () => {
  it('comes back hidden after a restart, and remembers each toggle', () => {
    expect(getUI().sideHidden).toBe(true);
    toggleSidebar();
    expect(getUI().sideHidden).toBe(false);
    expect(JSON.parse(saved.get('yoji.display') ?? '{}').sideHidden).toBe(false);
    toggleSidebar();
    expect(JSON.parse(saved.get('yoji.display') ?? '{}').sideHidden).toBe(true);
  });

  it('leads the tab bar, ahead of back and forward, and says what it will do', () => {
    const hidden = tabBar(true), shown = tabBar(false);
    expect(hidden.indexOf('aria-label="Show sidebar"')).toBeLessThan(hidden.indexOf('aria-label="Back"'));
    expect(hidden).toContain('title="Show sidebar  ⌘\\"');
    expect(shown).toContain('aria-label="Hide sidebar"');
    expect(shown).toContain('aria-expanded="true"');
  });

  it('reserves room for the window buttons before the toggle', () => {
    expect(tabBar(true).indexOf('tabs-lights')).toBeLessThan(tabBar(true).indexOf('tabs-side'));
    expect(renderToStaticMarkup(createElement(Tabs, { onNavigate: () => undefined }))).not.toContain('tabs-side');
  });
});

describe('sidebar edge', () => {
  const l = sideLimits(236);

  it('scales every limit from the default width, as measured in the clip', () => {
    expect(l).toEqual({ max: 328, fadeStart: 162, fadeEnd: 111, snap: 105 });
    expect(sideLimits(200)).toEqual({ max: 278, fadeStart: 137, fadeEnd: 94, snap: 89 });
  });

  it('fades the contents out between fadeStart and fadeEnd, and only there', () => {
    expect(sideFade(300, l)).toBe(1);
    expect(sideFade(162, l)).toBe(1);
    expect(sideFade(136.5, l)).toBeCloseTo(0.5);
    expect(sideFade(111, l)).toBe(0);
    expect(sideFade(40, l)).toBe(0);
  });

  it('lets go hidden below the snap point, whole inside the fade, and no wider than the widest', () => {
    expect(settleWidth(104, l)).toBeNull();
    expect(settleWidth(130, l)).toBe(162);
    expect(settleWidth(250.4, l)).toBe(250);
    expect(settleWidth(400, l)).toBe(328);
  });

  it('shows only the ways the edge can still go', () => {
    expect(railCursor(null, l)).toBe('e-resize');
    expect(railCursor(328, l)).toBe('w-resize');
    expect(railCursor(240, l)).toBe('col-resize');
  });

  it('remembers a dragged width across launches', () => {
    setUI({ sideW: 280 });
    expect(JSON.parse(saved.get('yoji.display') ?? '{}').sideW).toBe(280);
  });
});

describe('sidebar row steps', () => {
  // The Tasks row's natural widths for "4 overdue · 28", "4 · 28" and "• 28", measured in Electron (scripts/sidebar-sweep.cjs).
  const tasks = [175, 126, 109];

  it('shows the fullest step that fits whole', () => {
    expect(pickStep(tasks, 200)).toBe(0);
    expect(pickStep(tasks, 175)).toBe(0);
    expect(pickStep(tasks, 174.5)).toBe(1);
    expect(pickStep(tasks, 126)).toBe(1);
    expect(pickStep(tasks, 120)).toBe(2);
  });

  it('keeps the most compact step when nothing fits, so the title ellipsizes instead', () => {
    expect(pickStep(tasks, 60)).toBe(2);
  });
});
