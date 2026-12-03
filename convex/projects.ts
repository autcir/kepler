import { ConvexError, v } from 'convex/values';
import { isProjectIcon } from '../src/shared/projectIcons';
import type { Id } from './_generated/dataModel';
import { userMutation } from './lib';
import type { UndoEntry } from './lib';

function checkIcon(icon: string | undefined): void {
  if (icon && !isProjectIcon(icon)) throw new ConvexError('Unknown project icon');
}

/** Projects group tasks. Deleting one keeps its tasks and clears their project. */
export const create = userMutation({
  args: { name: v.string(), color: v.string(), icon: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const name = a.name.trim();
    if (!name) throw new ConvexError('Name the project');
    checkIcon(a.icon);
    const last = (await ctx.db.query('projects').collect()).reduce((m, p) => Math.max(m, p.order), -1);
    const id = await ctx.db.insert('projects', { name, color: a.color, order: last + 1, createdAt: Date.now(), ...(a.icon ? { icon: a.icon } : {}) });
    const undo: UndoEntry[] = [{ table: 'projects', id, before: null }];
    return { id, undo };
  },
});

/** `icon: ''` goes back to the default glyph. */
export const update = userMutation({
  args: { id: v.string(), name: v.optional(v.string()), color: v.optional(v.string()), order: v.optional(v.number()), icon: v.optional(v.string()) },
  handler: async (ctx, { id, ...patch }) => {
    const pid = ctx.db.normalizeId('projects', id);
    const cur = pid && (await ctx.db.get(pid));
    if (!cur) throw new ConvexError('That project no longer exists');
    if (patch.name !== undefined && !patch.name.trim()) throw new ConvexError('Name the project');
    checkIcon(patch.icon);
    const { _id, _creationTime, ...before } = cur;
    await ctx.db.patch(cur._id, { ...patch, ...(patch.name ? { name: patch.name.trim() } : {}), ...(patch.icon === '' ? { icon: undefined } : {}) });
    const undo: UndoEntry[] = [{ table: 'projects', id, before }];
    return { undo };
  },
});

export const remove = userMutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const pid = ctx.db.normalizeId('projects', id);
    const cur = pid && (await ctx.db.get(pid));
    if (!cur) return { undo: [] as UndoEntry[] };
    const { _id, _creationTime, ...before } = cur;
    const undo: UndoEntry[] = [{ table: 'projects', id, before }];
    for (const t of await ctx.db.query('tasks').collect()) {
      if (t.project !== id) continue;
      const { _id: tid, _creationTime: _, ...tb } = t;
      undo.push({ table: 'tasks', id: tid, before: tb });
      await ctx.db.patch(tid as Id<'tasks'>, { project: undefined });
    }
    await ctx.db.delete(cur._id);
    return { undo };
  },
});
