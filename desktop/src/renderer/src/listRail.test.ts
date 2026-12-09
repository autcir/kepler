import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const saved = vi.hoisted(() => {
  const saved = new Map<string, string>([['yoji.display', JSON.stringify({ agentListW: 300 })]]);
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as Storage;
  return saved;
});

import { keepListWidth, LIST_DEFAULT, LIST_MAX, LIST_MIN, listCursor, ListRail, listWidth } from './ListRail';
import { getUI } from './store';

const kept = () => (JSON.parse(saved.get('yoji.display') ?? '{}') as { agentListW?: number | null }).agentListW;

describe('the agents list edge', () => {
  it('keeps the list between 320 and 420 px, 380 by default', () => {
    expect([LIST_MIN, LIST_DEFAULT, LIST_MAX]).toEqual([320, 380, 420]);
    expect(listWidth(null)).toBe(380);
    expect(listWidth(100)).toBe(320);
    expect(listWidth(319.6)).toBe(320);
    expect(listWidth(333.4)).toBe(333);
    expect(listWidth(900)).toBe(420);
    expect(listWidth(Number.NaN)).toBe(380);
  });

  it('comes back at the width it was dragged to after a restart, and remembers each drag clamped', () => {
    expect(getUI().agentListW).toBe(300);
    expect(listWidth(getUI().agentListW)).toBe(320);
    keepListWidth(333);
    expect(kept()).toBe(333);
    keepListWidth(1000);
    expect(getUI().agentListW).toBe(420);
    expect(kept()).toBe(420);
    keepListWidth(10);
    expect(kept()).toBe(320);
  });

  it('goes back to the default width on a double-click, and remembers that too', () => {
    keepListWidth(300);
    const rail = renderToStaticMarkup(createElement(ListRail, { list: { current: null } }));
    expect(rail).toContain('role="separator"');
    expect(rail).toContain('double-click for the default width');
    keepListWidth(null);
    expect(getUI().agentListW).toBeNull();
    expect(kept()).toBeNull();
    expect(listWidth(getUI().agentListW)).toBe(380);
  });

  it('shows which ways the edge can still move, like the sidebar edge', () => {
    expect(listCursor(320)).toBe('e-resize');
    expect(listCursor(360)).toBe('col-resize');
    expect(listCursor(420)).toBe('w-resize');
  });

  it('draws the list at the kept width, between the limits', () => {
    const css = readFileSync(new URL('Agents.css', import.meta.url), 'utf8');
    expect(css).toContain('width:var(--list-user,380px);min-width:320px;max-width:420px}');
  });
});
