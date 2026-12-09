// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { AgentMessage } from '../../shared/agentClient';
import { Model } from '../../shared/model';

// One of your tasks the answer named (in its prose and a button) but never cited, as replies stored before this change.
vi.mock('./data', async (original) => {
  const holiday = new Model({ tasks: [{ _id: 't104', num: 104, title: 'Holiday flights visual', notes: '', status: 'todo', priority: 0, tags: [], length: 60, link: '', checklist: [], createdAt: 1, updatedAt: 1 }], sessions: [], tags: [], nextNum: 200 } as never);
  return { ...(await original<typeof import('./data')>()), useModel: () => holiday, getModel: () => holiday };
});
const opened = vi.hoisted(() => [] as string[]);
vi.mock('./actions', async (original) => ({ ...(await original<typeof import('./actions')>()), revealTask: (t: { _id: string }) => void opened.push(t._id) }));
beforeAll(() => void ((globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true));

const { Reply } = await import('./AgentPanel');

const sources = [
  { kind: 'task', id: 't105', label: 'YJ-105 Black Friday deals + coupon search launch: visual' },
  { kind: 'task', id: 't109', label: 'YJ-109 Launch: Live flight tracking for holiday travel' },
];
const text = [
  'Closest match is the Black Friday visual. Nothing says "film" outright.',
  '',
  '- YJ-105 **Tue, 60m**, due **Wed Nov 25**, yours. Maya needs an approved title frame.',
  '- YJ-109 **Tomorrow 12:00**. Just the launch; its visual is YJ-104.',
].join('\n');
const message = (m: Partial<AgentMessage> = {}) => ({ _id: 'm1', status: 'done', text, sources, choices: ['Open YJ-104', 'Break YJ-105 into subtasks', 'Schedule YJ-105 at a time'], steps: [], cards: [], createdAt: 1, ...m }) as unknown as AgentMessage;
const html = (m?: Partial<AgentMessage>) => {
  const box = document.createElement('div');
  act(() => createRoot(box).render(createElement(Reply, { conn: null as never, m: message(m), onChoice: () => undefined, onRetry: null, onToggle: () => undefined, last: true })));
  return box.innerHTML;
};
const css = readFileSync(`${__dirname}/AgentPanel.css`, 'utf8');

describe('yoji Agent answer on Mac: tasks as a list, chip first', () => {
  it('draws one task per list line with a compact chip, the id alone, at the start of the line', () => {
    const items = [...html().matchAll(/<li dir="auto">(.*?)<\/li>/g)].map((x) => x[1]);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatch(/^<button type="button" class="ya-pill" aria-label="YJ-105 Black Friday deals \+ coupon search launch: visual">YJ-105<\/button> <strong>Tue, 60m<\/strong>/);
    expect(items[1]).toMatch(/^<button type="button" class="ya-pill" aria-label="YJ-109 Launch: Live flight tracking for holiday travel">YJ-109<\/button>/);
  });

  it('turns a task named mid-sentence into a chip too, never a bare id, and unbolds a bolded id', () => {
    expect(html({ text: 'Next: **YJ-105**, **Tue 9:00**.' })).toContain('Next: <button type="button" class="ya-pill" aria-label="YJ-105 Black Friday deals + coupon search launch: visual">YJ-105</button>, <strong>Tue 9:00</strong>.');
    expect(html()).toContain('its visual is <button type="button" class="ya-pill" aria-label="YJ-104 Holiday flights visual">YJ-104</button>');
    expect(html().replace(/<button type="button" class="ya-(pill|ref)".*?<\/button>/g, '').replace(/<div class="ya-acts">.*$/, '')).not.toContain('YJ-');
  });

  it('chips a task once: a later mention, or one in a list line that names the task in words, is a quiet link to it', () => {
    const page = html({ text: ['Start with YJ-105 today.', '', '- Black Friday visual YJ-105, **Tue**. Then YJ-109.', '- Its launch YJ-109 is set.'].join('\n') });
    expect([...page.matchAll(/class="ya-(pill|ref)"[^>]*>(YJ-\d+)</g)].map((x) => `${x[1]} ${x[2]}`)).toEqual(['pill YJ-105', 'ref YJ-105', 'pill YJ-109', 'ref YJ-109']);
  });

  it('opens the task from a chip or a quiet link, and shows the title on hover', async () => {
    vi.useFakeTimers();
    const box = document.body.appendChild(document.createElement('div'));
    act(() => createRoot(box).render(createElement(Reply, { conn: null as never, m: message({ text: 'Its visual is YJ-104, and YJ-104 looks done.' }), onChoice: () => undefined, onRetry: null, onToggle: () => undefined, last: false })));
    const [chip, ref] = [...box.querySelectorAll<HTMLButtonElement>('.ya-pill, .ya-ref')];
    act(() => void chip.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
    act(() => void vi.advanceTimersByTime(300));
    expect(document.querySelector('.ya-tip')?.textContent).toBe('Holiday flights visual');
    act(() => void chip.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })));
    expect(document.querySelector('.ya-tip')).toBeNull();
    act(() => ref.click());
    act(() => chip.click());
    expect(opened).toEqual(['t104', 't104']);
    vi.useRealTimers();
    box.remove();
  });

  it('names each button\'s task in words, sends the step with its id, and keeps the full title and id in the tooltip', () => {
    const buttons = [...html().matchAll(/<div class="ya-acts">(.*?)<\/div>/g)][0][1];
    expect([...buttons.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((x) => x[1])).toEqual(['Open Holiday flights visual', 'Break Black Friday deals… into subtasks', 'Schedule Black Friday deals… at a time']);
    expect(buttons).toContain('title="YJ-104 Holiday flights visual"');
    expect(buttons).toContain('title="YJ-105 Black Friday deals + coupon search launch: visual"');
  });

  it('keeps a chip on one line, small, so a line breaks before it rather than inside it, and spaces paragraphs and list lines', () => {
    expect(css).toMatch(/\.ya-pill\{[^}]*display:inline-flex[^}]*white-space:nowrap/);
    expect(css).not.toMatch(/\.ya-pill \.t\{/);
    expect(css).toMatch(/\.ya-ref\{[^}]*display:inline[;}][^}]*background:none[^}]*white-space:nowrap/);
    expect(css).toMatch(/\.ya-tip\{position:fixed;[^}]*pointer-events:none/);
    expect(css).toContain('.ya-text{line-height:1.6}');
    expect(css).toContain('.ya-text .md>*+*{margin-top:10px}');
    expect(css).toContain('.ya-text .md li+li{margin-top:6px}');
    expect(css).toContain('.ya-text .md li>.ya-pill:first-child{margin-left:0}');
  });
});
