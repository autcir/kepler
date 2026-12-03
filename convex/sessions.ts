import { v } from 'convex/values';
import { runOp, userMutation } from './lib';

export const create = userMutation({
  args: { day: v.string(), start: v.number(), end: v.number(), title: v.optional(v.string()), draft: v.optional(v.boolean()) },
  handler: (ctx, a) => runOp(ctx, { kind: 'createSession', ...a }),
});

/** A draft's popover closed with the session kept: it now shows on Google like any other session. */
export const keep = userMutation({
  args: { id: v.string() },
  handler: (ctx, a) => runOp(ctx, { kind: 'keepSession', ...a }),
});

/** Set the title and/or tag (null clears the tag), or keep the session off the task-sessions calendar. */
export const update = userMutation({
  args: { id: v.string(), title: v.optional(v.string()), tag: v.optional(v.union(v.string(), v.null())), unmirrored: v.optional(v.boolean()) },
  handler: (ctx, a) => runOp(ctx, { kind: 'updateSession', ...a }),
});

/** The popover's name field: a solo session renames its task, anything else renames the session. */
export const rename = userMutation({
  args: { id: v.string(), title: v.string() },
  handler: (ctx, a) => runOp(ctx, { kind: 'renameSession', ...a }),
});

/** The popover's tag dots: a solo session without its own tag recolors its task instead. */
export const toggleTag = userMutation({
  args: { id: v.string(), tag: v.string() },
  handler: (ctx, a) => runOp(ctx, { kind: 'toggleSessionTag', ...a }),
});

/** Move or resize. Resizing a solo session sets its task's length. */
export const move = userMutation({
  args: { id: v.string(), day: v.string(), start: v.number(), end: v.number() },
  handler: (ctx, a) => runOp(ctx, { kind: 'moveSession', ...a }),
});

/** Delete a session; its tasks become unscheduled. */
export const remove = userMutation({
  args: { id: v.string() },
  handler: (ctx, a) => runOp(ctx, { kind: 'deleteSession', ...a }),
});
