import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';
import { userAction, userMutation } from './lib';
import { MAX_FILE_BYTES, storableType, UNSTORABLE } from '../src/shared/documentContent';

/** A one-time URL the app uploads an image to; the upload answers with its storage id. */
export const uploadUrl = userMutation({
  args: {},
  handler: (ctx) => ctx.storage.generateUploadUrl(),
});

/**
 * An upload's public URL, which descriptions and documents embed, or why it gets none. The upload URL takes any file,
 * so this is where the apps' limits hold: a file over 50 MB, or of a type a browser would run, gets no URL.
 */
async function urlOf(ctx: MutationCtx, storageId: Id<'_storage'>): Promise<{ url: string } | { refused: string }> {
  const file = await ctx.db.system.get(storageId);
  if (file && file.size > MAX_FILE_BYTES) return { refused: 'This file is over 50 MB, the most a document holds.' };
  if (file && !storableType(file.contentType)) return { refused: UNSTORABLE };
  const url = file && (await ctx.storage.getUrl(storageId));
  if (!url) throw new Error('Upload not found');
  return { url };
}

/** The URL of an uploaded image or file (urlOf), for apps from before fileUrl. A refused upload stays in storage. */
export const imageUrl = userMutation({
  args: { storageId: v.id('_storage') },
  handler: async (ctx, { storageId }) => {
    const r = await urlOf(ctx, storageId);
    if ('refused' in r) throw new ConvexError(r.refused);
    return r.url;
  },
});

/** urlOf, deleting a refused upload. It returns the refusal, since a mutation that throws would keep the file. */
export const claim = internalMutation({
  args: { storageId: v.id('_storage') },
  handler: async (ctx, { storageId }) => {
    const r = await urlOf(ctx, storageId);
    if ('refused' in r) await ctx.storage.delete(storageId);
    return r;
  },
});

/** The URL of an uploaded image or file (urlOf); a refused upload is deleted. */
export const fileUrl = userAction({
  args: { storageId: v.id('_storage') },
  handler: async (ctx, { storageId }): Promise<string> => {
    const r = await ctx.runMutation(internal.files.claim, { storageId });
    if ('refused' in r) throw new ConvexError(r.refused);
    return r.url;
  },
});

/** Deletes an upload nothing embeds any more; run from the CLI (`npx convex run files:remove`). */
export const remove = internalMutation({
  args: { storageId: v.id('_storage') },
  handler: (ctx, { storageId }) => ctx.storage.delete(storageId),
});
