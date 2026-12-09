// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import type { ChecklistItem } from '../src/shared/types';
import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');
const legacy = [{ text: 'Review', done: false }, { text: 'Draft', done: true }];

async function setup(checklist: ChecklistItem[] = legacy) {
  const t = convexTest(schema, modules);
  const id = await t.run((ctx) => ctx.db.insert('tasks', {
    num: 12, title: 'Prepare release', notes: '', status: 'todo', priority: 0,
    tags: [], length: 60, link: '', checklist, createdAt: 1, updatedAt: 1,
  }));
  return { t, id };
}

describe('persisted subtask dates', () => {
  it('reads and edits existing checklist documents without migrating them', async () => {
    const { t, id } = await setup();
    expect((await t.query(api.data.snapshot, {})).tasks[0].checklist).toEqual(legacy);
    await t.mutation(api.tasks.update, { id, patch: { notes: 'Keep existing items' } });
    const saved = (await t.query(api.data.snapshot, {})).tasks[0];
    expect(saved).toMatchObject({ _id: id, num: 12, checklist: legacy });
    expect(saved.checklist.every((item) => !Object.hasOwn(item, 'date'))).toBe(true);
    expect(saved).not.toHaveProperty('subtasks');
  });

  it('adds and edits one date while preserving sibling items, with undo for both edits', async () => {
    const { t, id } = await setup();
    const dated = [{ ...legacy[0], date: '2026-10-14' }, legacy[1]];
    const added = await t.mutation(api.tasks.update, { id, patch: { checklist: dated } });
    expect((await t.query(api.data.snapshot, {})).tasks[0].checklist).toEqual(dated);

    const changed = [{ ...dated[0], date: '2026-10-16' }, dated[1]];
    const edited = await t.mutation(api.tasks.update, { id, patch: { checklist: changed } });
    expect((await t.query(api.data.snapshot, {})).tasks[0].checklist).toEqual(changed);
    await t.mutation(api.undo.restore, { entries: edited.undo });
    expect((await t.query(api.data.snapshot, {})).tasks[0].checklist).toEqual(dated);
    await t.mutation(api.undo.restore, { entries: added.undo });
    expect((await t.query(api.data.snapshot, {})).tasks[0].checklist).toEqual(legacy);
  });

  it('retains the date when completing a subtask and undoing completion', async () => {
    const dated = [{ text: 'Review', done: false, date: '2026-10-14' }];
    const { t, id } = await setup(dated);
    const completed = [{ ...dated[0], done: true }];
    const result = await t.mutation(api.tasks.update, { id, patch: { checklist: completed } });
    expect((await t.query(api.data.snapshot, {})).tasks[0].checklist).toEqual(completed);
    await t.mutation(api.undo.restore, { entries: result.undo });
    expect((await t.query(api.data.snapshot, {})).tasks[0].checklist).toEqual(dated);
  });

  it('clears a completed subtask date and restores it on undo', async () => {
    const dated = [{ text: 'Review', done: true, date: '2026-10-14' }, { text: 'Draft', done: false, date: '2026-10-15' }];
    const { t, id } = await setup(dated);
    const cleared = [{ text: 'Review', done: true }, dated[1]];
    const result = await t.mutation(api.tasks.update, { id, patch: { checklist: cleared } });
    const saved = (await t.query(api.data.snapshot, {})).tasks[0].checklist;
    expect(saved).toEqual(cleared);
    expect(saved[0]).not.toHaveProperty('date');
    await t.mutation(api.undo.restore, { entries: result.undo });
    expect((await t.query(api.data.snapshot, {})).tasks[0].checklist).toEqual(dated);
  });

  it('restores dated items after deleting their parent task', async () => {
    const checklist = [{ text: 'Review', done: true, date: '2026-10-14' }, ...legacy];
    const { t, id } = await setup(checklist);
    const result = await t.mutation(api.tasks.remove, { id });
    expect((await t.query(api.data.snapshot, {})).tasks).toEqual([]);
    const { remap } = await t.mutation(api.undo.restore, { entries: result.undo });
    expect((await t.query(api.data.snapshot, {})).tasks[0]).toMatchObject({ _id: remap[id], num: 12, checklist });
  });

  it.each([null, 20261014, '2026-02-30', '10/14/2026'])('rejects invalid date %j without altering existing items', async (date) => {
    const { t, id } = await setup();
    await expect(t.mutation(api.tasks.update, {
      id, patch: { checklist: [{ text: 'Review', done: false, date: date as string }] },
    })).rejects.toThrow();
    expect((await t.query(api.data.snapshot, {})).tasks[0].checklist).toEqual(legacy);
  });
});
