import { ConvexError, v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import type { MutationCtx } from './_generated/server';
import { userMutation } from './lib';
import type { UndoEntry } from './lib';

const MAX_NAME = 32;

/** Tag names are what quick add matches after a `#`, so they stay lowercase letters, numbers and hyphens. */
function cleanName(raw: string): string {
  const name = raw.trim().toLowerCase();
  if (!name) throw new ConvexError('Name the tag');
  if (name.length > MAX_NAME) throw new ConvexError(`Tag names are at most ${MAX_NAME} characters`);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new ConvexError('Tag names use letters, numbers and hyphens');
  return name;
}

function cleanColor(raw: string): string {
  const color = raw.trim();
  if (!color) throw new ConvexError('Pick a color');
  return color;
}

async function assertFree(ctx: MutationCtx, name: string, except?: Doc<'tags'>['_id']): Promise<void> {
  const dup = await ctx.db.query('tags').withIndex('by_name', (q) => q.eq('name', name)).first();
  if (dup && dup._id !== except) throw new ConvexError(`A tag named ${name} already exists`);
}

/** Renames a tag on every task and session that uses it, or removes it when `to` is null. */
async function retag(ctx: MutationCtx, from: string, to: string | null, undo: UndoEntry[]): Promise<void> {
  for (const t of await ctx.db.query('tasks').collect()) {
    if (!t.tags.includes(from)) continue;
    const { _id, _creationTime, ...before } = t;
    const tags = to ? [...new Set(t.tags.map((x) => (x === from ? to : x)))] : t.tags.filter((x) => x !== from);
    await ctx.db.patch(_id, { tags });
    undo.push({ table: 'tasks', id: _id, before });
  }
  for (const s of await ctx.db.query('sessions').collect()) {
    if (s.tag !== from) continue;
    const { _id, _creationTime, ...before } = s;
    await ctx.db.patch(_id, { tag: to ?? undefined });
    undo.push({ table: 'sessions', id: _id, before });
  }
}

export const create = userMutation({
  args: { name: v.string(), color: v.string() },
  handler: async (ctx, a) => {
    const name = cleanName(a.name), color = cleanColor(a.color);
    await assertFree(ctx, name);
    const last = (await ctx.db.query('tags').collect()).reduce((m, g) => Math.max(m, g.order), -1);
    const id = await ctx.db.insert('tags', { name, color, order: last + 1 });
    const undo: UndoEntry[] = [{ table: 'tags', id, before: null }];
    return { id, undo };
  },
});

/** Renaming carries the new name to every task's tags and every session's tag. */
export const update = userMutation({
  args: { id: v.string(), name: v.optional(v.string()), color: v.optional(v.string()), order: v.optional(v.number()) },
  handler: async (ctx, a) => {
    const tid = ctx.db.normalizeId('tags', a.id);
    const cur = tid && (await ctx.db.get(tid));
    if (!cur) throw new ConvexError('That tag no longer exists');
    const patch: { name?: string; color?: string; order?: number } = {};
    const undo: UndoEntry[] = [];
    if (a.name !== undefined) {
      const name = cleanName(a.name);
      if (name !== cur.name) {
        await assertFree(ctx, name, cur._id);
        patch.name = name;
        await retag(ctx, cur.name, name, undo);
      }
    }
    if (a.color !== undefined) patch.color = cleanColor(a.color);
    if (a.order !== undefined) patch.order = a.order;
    const { _id, _creationTime, ...before } = cur;
    await ctx.db.patch(cur._id, patch);
    undo.push({ table: 'tags', id: a.id, before });
    return { undo };
  },
});

/** Deleting a tag removes it from every task and session; the tasks stay. */
export const remove = userMutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const tid = ctx.db.normalizeId('tags', id);
    const cur = tid && (await ctx.db.get(tid));
    if (!cur) return { undo: [] as UndoEntry[] };
    const { _id, _creationTime, ...before } = cur;
    const undo: UndoEntry[] = [{ table: 'tags', id, before }];
    await retag(ctx, cur.name, null, undo);
    await ctx.db.delete(cur._id);
    return { undo };
  },
});
