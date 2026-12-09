import { describe, expect, it, vi } from 'vitest';
import { clampRatio, DIVIDER, dropTab, followTabs, PANE_MIN_H, PANE_MIN_W, paneToward, partnerOf, ratioAt, restoreSplit, splitMin, splitRoom, splitShown, unsplit, zoneAt, zoneRect, type SplitState } from './splitModel';

vi.mock('./integrationsData', () => ({}));
vi.mock('./agentsUi', () => ({}));
vi.mock('./Captains', () => ({}));
const { FLIGHT_CHAT_MIN, flightRoom } = await import('./InFlight');

const both = { row: true, column: true };
const pair: SplitState = { a: 'tasks', b: 'agents', axis: 'row', ratio: 0.5 };
const tabs = ['tasks', 'agents', 'cal', 'inbox'];

describe('a Settings tab in the split', () => {
  const strip = ['tasks', 'agents', 'settings'];

  it('splits beside another tab, ends the split when it closes, and stays out of a split it is not in', () => {
    const dropped = dropTab(null, false, strip, 'tasks', 'settings', 'right');
    expect(dropped).toEqual({ split: { a: 'tasks', b: 'settings', axis: 'row', ratio: 0.5 }, active: 'settings' });
    expect(splitShown(dropped!.split, 'settings', strip, both)).toBe(true);
    expect(followTabs(dropped!.split, strip, ['tasks', 'agents'])).toBeNull();
    expect(splitShown(pair, 'settings', strip, both)).toBe(false);
    expect(unsplit(dropped!.split, 'settings')).toEqual({ split: null, active: 'tasks' });
  });
});

describe('split room and the narrow fallback', () => {
  it('needs two panes at their minimum and the divider', () => {
    expect(splitMin('row')).toBe(2 * PANE_MIN_W + DIVIDER);
    expect(splitMin('column')).toBe(2 * PANE_MIN_H + DIVIDER);
    expect(splitRoom(721, 441)).toEqual({ row: true, column: true });
    expect(splitRoom(720, 440)).toEqual({ row: false, column: false });
  });

  it('shows the split only while the active tab is one of its two, both are open, and it fits', () => {
    expect(splitShown(pair, 'tasks', tabs, both)).toBe(true);
    expect(splitShown(pair, 'agents', tabs, both)).toBe(true);
    expect(splitShown(pair, 'cal', tabs, both)).toBe(false);
    expect(splitShown(pair, 'tasks', ['tasks', 'cal'], both)).toBe(false);
    expect(splitShown(null, 'tasks', tabs, both)).toBe(false);
  });

  it('collapses to the focused tab when the window gets too narrow for a side-by-side split, and comes back with room', () => {
    const narrow = splitRoom(700, 800);
    expect(splitShown(pair, 'tasks', tabs, narrow)).toBe(false);
    expect(splitShown({ ...pair, axis: 'column' }, 'tasks', tabs, narrow)).toBe(true);
    expect(splitShown(pair, 'tasks', tabs, splitRoom(900, 800))).toBe(true);
  });

  it('collapses a stacked split in a short window', () => {
    expect(splitShown({ ...pair, axis: 'column' }, 'tasks', tabs, splitRoom(1200, 400))).toBe(false);
  });
});

describe('divider', () => {
  it('keeps both panes at least their minimum width', () => {
    expect(clampRatio(0.1, 1001, 'row')).toBeCloseTo(PANE_MIN_W / 1000);
    expect(clampRatio(0.9, 1001, 'row')).toBeCloseTo(1 - PANE_MIN_W / 1000);
    expect(clampRatio(0.5, 1001, 'row')).toBe(0.5);
    expect(clampRatio(0.3, 1001, 'column')).toBe(0.3);
    expect(clampRatio(0.05, 1001, 'column')).toBeCloseTo(PANE_MIN_H / 1000);
  });

  it('falls back to half and half when there is no room for two panes, or the share is broken', () => {
    expect(clampRatio(0.8, 600, 'row')).toBe(0.5);
    expect(clampRatio(Number.NaN, 1001, 'row')).toBe(0.5);
  });

  it('turns a drag position into a share, clamped', () => {
    expect(ratioAt(400, 1001, 'row')).toBeCloseTo(0.4);
    expect(ratioAt(-50, 1001, 'row')).toBeCloseTo(0.36);
    expect(ratioAt(5000, 1001, 'row')).toBeCloseTo(0.64);
  });
});

describe('drop zones', () => {
  it('splits side by side by the nearer half', () => {
    expect(zoneAt(1000, 800, 100, 400, both)).toBe('left');
    expect(zoneAt(1000, 800, 900, 400, both)).toBe('right');
    expect(zoneAt(1000, 800, 499, 400, both)).toBe('left');
  });

  it('stacks only near the top or bottom edge, and only when that edge is nearer than a side', () => {
    expect(zoneAt(1000, 800, 500, 40, both)).toBe('top');
    expect(zoneAt(1000, 800, 500, 780, both)).toBe('bottom');
    expect(zoneAt(1000, 800, 30, 40, both)).toBe('left');
    expect(zoneAt(1000, 800, 400, 300, both)).toBe('left');
  });

  it('offers only what fits: stacked in a narrow window, nothing in a small one', () => {
    expect(zoneAt(600, 800, 100, 399, { row: false, column: true })).toBe('top');
    expect(zoneAt(600, 800, 100, 500, { row: false, column: true })).toBe('bottom');
    expect(zoneAt(1000, 300, 400, 20, { row: true, column: false })).toBe('left');
    expect(zoneAt(600, 300, 100, 100, { row: false, column: false })).toBeNull();
    expect(zoneAt(0, 300, 0, 0, both)).toBeNull();
  });

  it('previews half the view on that side', () => {
    expect(zoneRect('left', 1001, 800)).toEqual({ x: 0, y: 0, w: 500, h: 800 });
    expect(zoneRect('right', 1001, 800)).toEqual({ x: 501, y: 0, w: 500, h: 800 });
    expect(zoneRect('top', 1000, 801)).toEqual({ x: 0, y: 0, w: 1000, h: 400 });
    expect(zoneRect('bottom', 1000, 801)).toEqual({ x: 0, y: 401, w: 1000, h: 400 });
  });
});

describe('dropping a tab', () => {
  it('puts a tab dragged from the strip beside the active one, and focuses it', () => {
    expect(dropTab(null, false, tabs, 'tasks', 'cal', 'right')).toEqual({ split: { a: 'tasks', b: 'cal', axis: 'row', ratio: 0.5 }, active: 'cal' });
    expect(dropTab(null, false, tabs, 'tasks', 'cal', 'top')).toEqual({ split: { a: 'cal', b: 'tasks', axis: 'column', ratio: 0.5 }, active: 'cal' });
  });

  it('pairs the active tab, dragged into its own view, with the tab next to it', () => {
    expect(dropTab(null, false, tabs, 'agents', 'agents', 'left')).toEqual({ split: { a: 'agents', b: 'tasks', axis: 'row', ratio: 0.5 }, active: 'agents' });
    expect(dropTab(null, false, tabs, 'tasks', 'tasks', 'right')).toEqual({ split: { a: 'agents', b: 'tasks', axis: 'row', ratio: 0.5 }, active: 'tasks' });
    expect(dropTab(null, false, ['tasks'], 'tasks', 'tasks', 'right')).toBeNull();
  });

  it('moves a pane of the split to another side, keeping its share when the axis stays', () => {
    const wide = { ...pair, ratio: 0.7 };
    expect(dropTab(wide, true, tabs, 'tasks', 'tasks', 'right')).toEqual({ split: { a: 'agents', b: 'tasks', axis: 'row', ratio: 0.7 }, active: 'tasks' });
    expect(dropTab(wide, true, tabs, 'tasks', 'agents', 'bottom')).toEqual({ split: { a: 'tasks', b: 'agents', axis: 'column', ratio: 0.5 }, active: 'agents' });
  });

  it('replaces the pane that is not focused with a third tab', () => {
    expect(dropTab({ ...pair, ratio: 0.7 }, true, tabs, 'agents', 'cal', 'left')).toEqual({ split: { a: 'cal', b: 'agents', axis: 'row', ratio: 0.5 }, active: 'cal' });
  });

  it('starts a new split from the active tab when the stored one is not showing', () => {
    expect(dropTab(pair, false, tabs, 'inbox', 'cal', 'left')).toEqual({ split: { a: 'cal', b: 'inbox', axis: 'row', ratio: 0.5 }, active: 'cal' });
  });

  it('ignores a tab that is no longer open', () => {
    expect(dropTab(null, false, tabs, 'tasks', 'gone', 'left')).toBeNull();
  });
});

describe('getting out of a split', () => {
  it('a pane dragged back to the tab bar or closed leaves the other one filling the view', () => {
    expect(unsplit(pair, 'agents')).toEqual({ split: null, active: 'tasks' });
    expect(unsplit(pair, 'tasks')).toEqual({ split: null, active: 'agents' });
    expect(partnerOf(pair, 'tasks')).toBe('agents');
  });

  it('ends when either tab closes', () => {
    expect(followTabs(pair, tabs, ['tasks', 'cal', 'inbox'])).toBeNull();
    expect(followTabs(pair, tabs, ['agents', 'cal', 'inbox'])).toBeNull();
  });

  it('follows a tab that turns into another page in place, and survives a reorder', () => {
    expect(followTabs(pair, tabs, ['task:t1', 'agents', 'cal', 'inbox'])).toEqual({ ...pair, a: 'task:t1' });
    expect(followTabs(pair, tabs, ['agents', 'tasks', 'cal', 'inbox'])).toBe(pair);
    expect(followTabs(pair, tabs, ['cal', 'agents', 'tasks', 'inbox'])).toBe(pair);
  });

  it('does not mistake a closed tab plus a new one for a page change', () => {
    expect(followTabs(pair, tabs, ['agents', 'cal', 'inbox', 'documents'])).toBeNull();
  });
});

describe('persistence', () => {
  it('restores a saved split only while both its tabs are open', () => {
    expect(restoreSplit(JSON.stringify(pair), tabs)).toEqual(pair);
    expect(restoreSplit(JSON.stringify({ ...pair, ratio: 4 }), tabs)).toEqual(pair);
    expect(restoreSplit(JSON.stringify(pair), ['tasks'])).toBeNull();
    expect(restoreSplit(JSON.stringify({ ...pair, axis: 'diagonal' }), tabs)).toBeNull();
    expect(restoreSplit(JSON.stringify({ ...pair, b: 'tasks' }), tabs)).toBeNull();
    expect(restoreSplit('not json', tabs)).toBeNull();
    expect(restoreSplit(null, tabs)).toBeNull();
  });
});

describe('keyboard', () => {
  it('moves focus to the other pane with the arrow that points at it', () => {
    expect(paneToward(pair, 'tasks', 'ArrowRight')).toBe('agents');
    expect(paneToward(pair, 'agents', 'ArrowLeft')).toBe('tasks');
    expect(paneToward(pair, 'tasks', 'ArrowLeft')).toBeNull();
    expect(paneToward(pair, 'tasks', 'ArrowDown')).toBeNull();
    expect(paneToward({ ...pair, axis: 'column' }, 'tasks', 'ArrowDown')).toBe('agents');
  });
});

describe('In flight beside a split', () => {
  // In flight docked: the 300 px panel and its 8 px right margin, beside the main panel's 8 px right margin and 2 px of border.
  const DOCK = 318;

  it('keeps the window wide enough for both panes at their minimum while In flight is open', () => {
    const win = 1440, view = win - 236 - DOCK;
    expect(flightRoom(win, view, false, splitMin('row'))).toEqual({ min: 236 + DOCK + splitMin('row'), want: 236 + DOCK + splitMin('row') });
  });

  it('asks for no more than a single view does when the split is stacked', () => {
    const win = 1440, view = win - 236 - DOCK;
    expect(flightRoom(win, view, false)).toEqual({ min: 236 + DOCK + FLIGHT_CHAT_MIN, want: 236 + DOCK + FLIGHT_CHAT_MIN });
  });
});
