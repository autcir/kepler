// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Model } from '../../shared/model';
import type { Task } from '../../shared/types';
import { clickTask } from './actions';
import { useModel } from './data';
import { DEFAULT_PREFS, getUI, setUI, useUI } from './store';
import { TasksView } from './TasksView';

vi.mock('./actions', () => ({
  DATE_FILTERS: [], TAG_COLORS: [],
  pickedRows: () => ({ tasks: [], subs: [] }),
  ...Object.fromEntries(['clearPicks', 'rangePick', 'togglePick', 'clickTask', 'delSel', 'loadOwners', 'moveToGroup', 'openDisplay', 'openFilters', 'openMenu', 'openQuick', 'pick', 'pickSubtaskDate', 'pickSubtaskOwner', 'pickSubtaskStatus', 'recolorProject', 'reorder', 'setProjectIcon', 'toggleDone'].map((name) => [name, vi.fn()])),
}));
vi.mock('./data', () => ({ act: vi.fn(), getModel: vi.fn(), useModel: vi.fn() }));
vi.mock('./motion', () => ({ useFlip: vi.fn() }));
vi.mock('./store', async (original) => ({ ...(await original<typeof import('./store')>()), useUI: vi.fn() }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const URL = 'https://x.com/maraquinn/status/2000000000000000001?a=AbCdEf1234567890Gh&s=46';
const task: Task = { _id: 'task', _creationTime: 1, num: 68, title: `Add stageshow to lumen ${URL}`, notes: '', status: 'todo', priority: 0, tags: [], length: 30, link: '', checklist: [], createdAt: 1, updatedAt: 1 };

let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
const open = vi.fn();
const $ = (sel: string) => host.querySelector<HTMLElement>(sel)!;
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));

function draw(board: boolean) {
  const m = new Model({ tasks: [task], sessions: [], tags: [], nextNum: 69 });
  vi.mocked(useModel).mockReturnValue(m);
  setUI({ layout: board ? 'board' : 'list' });
  vi.mocked(useUI).mockReturnValue(getUI());
  act(() => root.render(createElement(TasksView)));
}

beforeEach(() => {
  setUI({ ...DEFAULT_PREFS, folded: {}, picked: [], project: null, tag: null, page: 'tasks', sel: null, editing: null });
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  open.mockClear();
  vi.mocked(clickTask).mockClear();
  vi.stubGlobal('open', open);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe.each([['list row', false, '.row[data-task]'], ['board card', true, '.card[data-task]']] as const)('a link in a %s title', (_, board, row) => {
  it('draws as a short chip and keeps the rest of the title as text', () => {
    draw(board);
    const chip = $(`${row} .lchip`);
    expect(chip.textContent).toBe('x.com/maraquinn');
    expect(chip.getAttribute('href')).toBe(URL);
    expect(chip.parentElement!.textContent).toBe('Add stageshow to lumen x.com/maraquinn');
  });

  it('opens the link in the browser and not the task', () => {
    draw(board);
    click($(`${row} .lchip`));
    expect(open).toHaveBeenCalledWith(URL, '_blank', 'noopener');
    expect(clickTask).not.toHaveBeenCalled();
  });

  it('leaves a click on the rest of the row opening the task', () => {
    draw(board);
    click(board ? $(row) : $(`${row} .ti`));
    expect(open).not.toHaveBeenCalled();
    expect(clickTask).toHaveBeenCalledWith(expect.anything(), 'task');
  });

  it('dims the YJ number', () => {
    draw(board);
    const id = $(`${row} .id`);
    expect(id.textContent).toBe('YJ-68');
    expect(id.classList.contains('dim')).toBe(true);
  });
});

it('shows the raw title while editing', () => {
  setUI({ sel: { kind: 'task', id: 'task' }, editing: 'task' });
  draw(false);
  expect(host.querySelector('.row[data-task] .lchip')).toBeNull();
  expect(host.querySelector<HTMLTextAreaElement | HTMLInputElement>('.row[data-task] .ti-edit')!.value).toBe(task.title);
});

it('dims numbers a step under the muted text colour', () => {
  const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');
  expect(css).toContain('.id.dim{color:color-mix(in oklab,var(--text-3) 70%,transparent)}');
});
