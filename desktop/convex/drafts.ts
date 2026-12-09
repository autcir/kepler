// Unsent draft text that follows you between the Mac and phone apps (src/shared/draftSync.ts), one row per conversation:
// Captains, crew threads and agent chats only. Slack and DM drafts are never stored here: edit and put refuse any other key.
// A cleared or sent draft stays as a row with empty text, so an older copy on the other device can't bring it back;
// rows are dropped after DRAFT_AGE, the same age at which a device drops its own drafts. Apps write through edit,
// which merges; put is the last-write-wins write that builds from before edit still use.
import { ConvexError, v } from 'convex/values';
import type { MutationCtx } from './_generated/server';
import { DRAFT_AGE, DRAFT_TEXT_MAX, syncedDraft, syncText, type DraftRow } from '../src/shared/draftSync';
import { mergeText } from '../src/shared/textMerge';
import { userMutation, userQuery } from './lib';
import { CANVAS_NAME } from '../src/shared/canvasAgent';

/** Old rows dropped per write; a handful a day are written, so this keeps up without a cron. */
const PRUNE = 8;

export const list = userQuery({
  args: {},
  handler: async (ctx): Promise<DraftRow[]> =>
    (await ctx.db.query('drafts').collect()).filter((d) => syncedDraft(d.conv)).map(({ conv, text, updatedAt, device }) => ({ conv, text, updatedAt, device })),
});

/** Refuses what never syncs and drops a few rows nobody touched for DRAFT_AGE. */
async function prepare(ctx: MutationCtx, conv: string, text: string): Promise<void> {
  if (!syncedDraft(conv)) throw new ConvexError(`Only Captain, crew thread and ${CANVAS_NAME} chat drafts sync; Slack and DM drafts stay on the device`);
  if (text.length > DRAFT_TEXT_MAX) throw new ConvexError('Draft too long to sync');
  for (const old of await ctx.db.query('drafts').withIndex('by_updated', (q) => q.lt('updatedAt', Date.now() - DRAFT_AGE)).take(PRUNE)) await ctx.db.delete(old._id);
}

/**
 * Saves one device's edit to a draft: `text` as it has it now, and `base`, the stored text it started from. When the
 * stored text has moved on since (the other device wrote meanwhile), the two are merged against `base` (textMerge.ts),
 * so neither device's typing is lost. Answers the stored row, which the device then merges its later typing into.
 * `updatedAt` only ever grows, so it orders the rows.
 */
export const edit = userMutation({
  args: { conv: v.string(), text: v.string(), base: v.string(), updatedAt: v.number(), device: v.string() },
  handler: async (ctx, { conv, text, base, updatedAt, device }): Promise<DraftRow> => {
    await prepare(ctx, conv, text);
    const cur = await ctx.db.query('drafts').withIndex('by_conv', (q) => q.eq('conv', conv)).unique();
    if (!cur) {
      const row = { conv, text: syncText(text), updatedAt, device };
      await ctx.db.insert('drafts', row);
      return row;
    }
    const merged = syncText(cur.text === syncText(base) ? text : mergeText(syncText(base), syncText(text), cur.text));
    if (merged === cur.text) return { conv, text: cur.text, updatedAt: cur.updatedAt, device: cur.device };
    if (merged.length > DRAFT_TEXT_MAX) throw new ConvexError('Draft too long to sync');
    const row = { conv, text: merged, updatedAt: Math.max(updatedAt, cur.updatedAt + 1), device };
    await ctx.db.patch(cur._id, row);
    return row;
  },
});

/** Saves one draft's text, unless the stored one was typed later (last write wins). Answers whether it was saved. */
export const put = userMutation({
  args: { conv: v.string(), text: v.string(), updatedAt: v.number(), device: v.string() },
  handler: async (ctx, { conv, text, updatedAt, device }): Promise<boolean> => {
    await prepare(ctx, conv, text);
    const row = { conv, text: text.trim() ? text : '', updatedAt, device };
    const cur = await ctx.db.query('drafts').withIndex('by_conv', (q) => q.eq('conv', conv)).unique();
    if (!cur) return (await ctx.db.insert('drafts', row), true);
    if (cur.updatedAt > updatedAt) return false;
    if (cur.text !== row.text || cur.updatedAt !== updatedAt || cur.device !== device) await ctx.db.patch(cur._id, row);
    return true;
  },
});
