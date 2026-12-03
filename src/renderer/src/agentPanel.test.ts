import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AgentMessage } from '../../shared/agentClient';

const { Work } = await import('./AgentPanel');

const base = { steps: ['Found YJ-105, YJ-104 and 2 more', 'Read YJ-105'], cards: [{ id: 'c1', kind: 'edit', state: 'applied', undoable: true, after: 1, lines: [{ key: 'a', task: 't', label: 'YJ-105', text: 'Date', from: 'Today', to: 'Fri' }] }], createdAt: 1_000 } as unknown as AgentMessage;
const html = (m: Partial<AgentMessage>) => renderToStaticMarkup(createElement(Work, { m: { ...base, ...m } }));
const rows = (h: string) => [...h.matchAll(/<span class="v[^"]*">([^<]+)<\/span>(?:<span class="d">([^<]+)<\/span>)?/g)].map((x) => [x[1], x[2] ?? '']);

describe('Ask yoji on Mac: step states', () => {
  it('while working, draws every step as a compact row in order, then a live Thinking row', () => {
    const h = html({ status: 'working' });
    expect(rows(h)).toEqual([['Found', 'YJ-105, YJ-104 and 2 more'], ['Changed', '1 task · 1 date'], ['Read', 'YJ-105'], ['Thinking', '']]);
    expect(h).toContain('class="ya-st run" role="status" aria-label="Kepler is working"');
    expect(h).toContain('class="ya-wk-body open"');
    expect(h).not.toContain('ya-sum');
  });

  it('once answered, folds the steps behind one line that says how long it worked', () => {
    const h = html({ status: 'done', doneAt: 9_400 });
    expect(h).toMatch(/<button type="button" class="ya-sum " aria-expanded="false">.*<span>Worked for 8 seconds<\/span>/);
    expect(h).toContain('class="ya-wk-body " inert=""');
    expect(h).not.toContain('Thinking');
  });

  it('a stopped reply says so; an answer that took no steps has no work line', () => {
    expect(html({ status: 'done', stopped: true, doneAt: 5_000 })).toContain('<span>Stopped after 4 seconds</span>');
    expect(html({ status: 'done', steps: [], cards: [], doneAt: 2_000 })).toBe('');
  });

  it('a failed read reads as empty, not as a result', () => {
    expect(html({ status: 'working', steps: ['Searched tasks, no matches'], cards: [] })).toMatch(/class="ya-st( fresh)? empty"/);
  });

  it('enters and opens on the 250 ms slide curve, and only fades under Reduce Motion', () => {
    const css = readFileSync(new URL('./AgentPanel.css', import.meta.url), 'utf8');
    expect(css).toContain('.ya-st.fresh{animation:ya-st-in var(--dur-slow) var(--ease-standard) both}');
    expect(css).toContain('.ya-wk-body{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows var(--dur-slow) var(--ease-standard),opacity var(--dur-slow) var(--ease-standard)}');
    expect(css).toContain('.ya-you.fresh{animation:ya-in var(--dur-slow) var(--ease-standard) both}');
    expect(css).toMatch(/prefers-reduced-motion:reduce\)\{[^]*\.ya-st\.fresh\{animation:ya-fade var\(--dur-fast\) linear both\}[^]*\.ya-text\.reveal\{-webkit-mask-image:none;mask-image:none/);
  });
});

describe('Ask yoji on Mac: copying from the panel', () => {
  const css = readFileSync(new URL('./AgentPanel.css', import.meta.url), 'utf8');
  it('every message selects (the app body is user-select:none), while its controls stay out of a selection', () => {
    expect(readFileSync(new URL('./styles.css', import.meta.url), 'utf8')).toMatch(/body\{[^}]*user-select:none/);
    expect(css).toContain('.ya-list{user-select:text;-webkit-user-select:text}');
    expect(css).toContain('.ya-list :is(.ya-sum,.ya-btn,.ya-fold,.ya-acts,.ya-start,.ya-copy){user-select:none;-webkit-user-select:none}');
  });

  it('an answer’s copy button shows on hover and while it says Copied', () => {
    expect(css).toContain('.ya-msg:hover .ya-copy,.ya-copy:focus-visible,.ya-copy.done{opacity:1}');
  });
});
