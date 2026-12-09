import { v } from 'convex/values';
import { DEFAULT_TAGS, TASK_PAGE, taskPages } from '../src/shared/types';
import { summarizeEmpty } from './documents';
import { counter, userMutation, userQuery } from './lib';

/**
 * Everything the app shows. A personal task list stays small enough to sync whole. Apps from before the split queries
 * below still read this; current ones put the same snapshot together from those (src/shared/sync.ts watchSnapshot).
 */
export const snapshot = userQuery({
  args: {},
  handler: async (ctx) => {
    const [tasks, sessions, tags, projects, c] = await Promise.all([
      ctx.db.query('tasks').collect(),
      ctx.db.query('sessions').collect(),
      ctx.db.query('tags').collect(),
      ctx.db.query('projects').collect(),
      ctx.db.query('counters').withIndex('by_name', (q) => q.eq('name', 'tasks')).unique(),
    ]);
    const last = c ? c.value : tasks.reduce((m, t) => Math.max(m, t.num), 0);
    return { tasks, sessions, tags: tags.sort((a, b) => a.order - b.order), projects: projects.sort((a, b) => a.order - b.order), nextNum: last + 1 };
  },
});

/** The tasks numbered from page * TASK_PAGE, so an edit to one task sends only its page again. */
export const tasks = userQuery({
  args: { page: v.number() },
  handler: (ctx, { page }) => ctx.db.query('tasks').withIndex('by_num', (q) => q.gte('num', page * TASK_PAGE).lt('num', (page + 1) * TASK_PAGE)).collect(),
});

export const sessions = userQuery({
  args: {},
  handler: (ctx) => ctx.db.query('sessions').collect(),
});

export const tags = userQuery({
  args: {},
  handler: async (ctx) => (await ctx.db.query('tags').collect()).sort((a, b) => a.order - b.order),
});

export const projects = userQuery({
  args: {},
  handler: async (ctx) => (await ctx.db.query('projects').collect()).sort((a, b) => a.order - b.order),
});

/** The next task number, as snapshot answers it, and how many pages of tasks there are to watch. */
export const numbers = userQuery({
  args: {},
  handler: async (ctx) => {
    const [c, top] = await Promise.all([ctx.db.query('counters').withIndex('by_name', (q) => q.eq('name', 'tasks')).unique(), ctx.db.query('tasks').withIndex('by_num').order('desc').first()]);
    const last = c ? c.value : (top?.num ?? 0);
    return { nextNum: last + 1, pages: taskPages(Math.max(last, top?.num ?? 0)) };
  },
});

/** Seeds the default tags and the task counter on first launch. Safe to call every time. */
export const init = userMutation({
  args: {},
  handler: async (ctx) => {
    if (!(await ctx.db.query('tags').first())) for (const t of DEFAULT_TAGS) await ctx.db.insert('tags', t);
    await counter(ctx);
    await summarizeEmpty(ctx);
    return null;
  },
});
