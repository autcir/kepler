import { beforeEach, describe, expect, it } from 'vitest';
import { shownRow } from '../../shared/shownRow';
import { inboxRead, stepRow } from './inboxRead';

// The Mac Inbox as far as reading goes: the list, the row picked, the row on screen (shownRow, as Inbox.tsx draws it), and
// the setRead calls it makes. Each read lands on the row the way Convex's optimistic update does, before the server answers.
function inbox(ids: string[]) {
  const rows = ids.map((_id) => ({ _id, read: false }));
  const reads: string[] = [];
  let picked: string | null = null;
  const r = inboxRead(
    (id) => (picked = id),
    (id) => {
      reads.push(id);
      rows.find((x) => x._id === id)!.read = true;
    },
  );
  const row = (id: string) => rows.find((x) => x._id === id)!;
  const shown = () => shownRow(picked, rows.map((x) => x._id), null);
  return {
    rows, reads, shown, row,
    click: (id: string) => r.pick(row(id)),
    rightClick: (id: string) => r.select(row(id)),
    key: (k: 'j' | 'k' | 'ArrowDown' | 'ArrowUp' | 'Enter') => {
      if (k === 'Enter') return r.pick(row(shown()!));
      const next = stepRow(rows, shown(), k === 'j' || k === 'ArrowDown' ? 1 : -1);
      if (next) r.pick(next);
    },
  };
}

describe('Mac Inbox: picking a row reads it, the row Inbox opens on stays unread', () => {
  let ibx: ReturnType<typeof inbox>;
  beforeEach(() => (ibx = inbox(['top', 'second', 'third', 'fourth'])));

  it('opens on the top row without reading it', () => {
    expect(ibx.shown()).toBe('top');
    expect(ibx.reads).toEqual([]);
    expect(ibx.row('top').read).toBe(false);
  });

  it('reads a clicked row at once', () => {
    ibx.click('second');
    expect(ibx.shown()).toBe('second');
    expect(ibx.reads).toEqual(['second']);
  });

  it('reads every row you click, however quickly you move on (the 1.5 s dwell kept these unread)', () => {
    ibx.click('second');
    ibx.click('third');
    ibx.click('fourth');
    expect(ibx.reads).toEqual(['second', 'third', 'fourth']);
    expect(ibx.rows.filter((r) => !r.read).map((r) => r._id)).toEqual(['top']);
  });

  it('reads the top row once you click it or press Enter on it', () => {
    ibx.click('top');
    expect(ibx.reads).toEqual(['top']);
    const other = inbox(['top', 'second']);
    other.key('Enter');
    expect(other.reads).toEqual(['top']);
  });

  it('reads each row J/K or the arrows land on, and none they did not', () => {
    ibx.key('j');
    expect(ibx.shown()).toBe('second');
    ibx.key('ArrowDown');
    expect(ibx.reads).toEqual(['second', 'third']);
    ibx.key('k');
    expect(ibx.shown()).toBe('second');
    expect(ibx.reads).toEqual(['second', 'third']);
    expect(ibx.row('top').read).toBe(false);
    expect(ibx.row('fourth').read).toBe(false);
  });

  it('stops at either end and lands on the first row from none', () => {
    ibx.key('ArrowUp');
    expect(ibx.shown()).toBe('top');
    expect(ibx.reads).toEqual(['top']);
    expect(stepRow(ibx.rows, null, 1)?._id).toBe('top');
    expect(stepRow(ibx.rows, 'fourth', 1)?._id).toBe('fourth');
    expect(stepRow([], null, 1)).toBeNull();
  });

  it('only selects on a right-click, so its menu can still mark the row read or leave it', () => {
    ibx.rightClick('third');
    expect(ibx.shown()).toBe('third');
    expect(ibx.reads).toEqual([]);
  });

  it('never re-sends read for a row that is read already', () => {
    ibx.click('second');
    ibx.click('second');
    ibx.key('Enter');
    expect(ibx.reads).toEqual(['second']);
  });
});
