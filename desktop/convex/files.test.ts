// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { defineSchema } from 'convex/server';
import { describe, expect, it } from 'vitest';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { integrationTables } from './integrationsSchema';
import base from './schema';
import { MAX_FILE_BYTES, storableType, UNSTORABLE } from '../src/shared/documentContent';

const schema = defineSchema({ ...base.tables, ...integrationTables });
const modules = import.meta.glob('./**/*.ts');

/** An upload as the app makes it. convex-test doesn't record the upload's Content-Type, so it is written onto the row. */
const upload = (t: ReturnType<typeof convexTest>, bytes: number | string, type?: string) =>
  t.run(async (ctx) => {
    const id = await ctx.storage.store(new Blob([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)]));
    if (type) await (ctx.db as unknown as { patch: (id: string, v: object) => Promise<void> }).patch(id, { contentType: type });
    return id;
  }) as Promise<Id<'_storage'>>;

describe('storableType', () => {
  it('keeps pictures, media, documents, archives, text and unknown binaries', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/heic', 'video/quicktime', 'audio/mp4', 'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.apple.keynote', 'application/x-iwork-keynote-sffkey', 'application/zip', 'application/json', 'application/octet-stream', 'text/plain', 'text/markdown', 'text/csv', 'text/plain; charset=utf-8'])
      expect(storableType(type), type).toBe(true);
  });

  it('refuses what a browser would run as a page or a script, and a missing type', () => {
    for (const type of ['text/html', 'TEXT/HTML; charset=utf-8', 'image/svg+xml', 'application/xhtml+xml', 'application/xml', 'text/xml', 'application/atom+xml', 'text/javascript', 'application/x-javascript',
      'application/ecmascript', 'multipart/form-data', 'font/woff2', 'image', '', undefined])
      expect(storableType(type), String(type)).toBe(false);
  });
});

describe('files.fileUrl', () => {
  it('hands out a URL for a file within the limits, and keeps the file', async () => {
    const t = convexTest(schema, modules);
    const id = await upload(t, 'bytes', 'image/png');
    expect(await t.action(api.files.fileUrl, { storageId: id })).toMatch(/^https?:\/\//);
    expect(await t.run((ctx) => ctx.db.system.get(id))).not.toBeNull();
  });

  it('deletes an upload it refuses, over 50 MB or of a type a browser would run', async () => {
    const t = convexTest(schema, modules);
    const big = await upload(t, MAX_FILE_BYTES + 1, 'video/mp4'), page = await upload(t, '<script>alert(1)</script>', 'text/html');
    await expect(t.action(api.files.fileUrl, { storageId: big })).rejects.toThrow(/over 50 MB/);
    await expect(t.action(api.files.fileUrl, { storageId: page })).rejects.toThrow(UNSTORABLE);
    expect(await t.run(async (ctx) => [await ctx.db.system.get(big), await ctx.db.system.get(page), await ctx.storage.get(big), await ctx.storage.get(page)])).toEqual([null, null, null, null]);
  });

  it('says an upload that is gone was not found', async () => {
    const t = convexTest(schema, modules);
    const id = await upload(t, 'bytes', 'image/png');
    await t.run((ctx) => ctx.storage.delete(id));
    await expect(t.action(api.files.fileUrl, { storageId: id })).rejects.toThrow(/Upload not found/);
  });
});

describe('files.imageUrl', () => {
  it('hands out a URL for a file within the limits', async () => {
    const t = convexTest(schema, modules);
    for (const type of ['image/png', 'application/pdf', 'application/octet-stream']) {
      const id = await upload(t, 'bytes', type);
      expect(await t.mutation(api.files.imageUrl, { storageId: id })).toMatch(/^https?:\/\//);
    }
    expect(await t.mutation(api.files.imageUrl, { storageId: await upload(t, MAX_FILE_BYTES, 'video/mp4') })).toMatch(/^https?:\/\//);
  });

  it('refuses a file over 50 MB', async () => {
    const t = convexTest(schema, modules);
    const id = await upload(t, MAX_FILE_BYTES + 1, 'video/mp4');
    await expect(t.mutation(api.files.imageUrl, { storageId: id })).rejects.toThrow(/over 50 MB/);
  });

  it('refuses HTML, SVG, XML, scripts and an untyped upload', async () => {
    const t = convexTest(schema, modules);
    for (const type of ['text/html', 'image/svg+xml', 'application/xml', 'text/javascript', undefined]) {
      const id = await upload(t, '<script>alert(1)</script>', type);
      await expect(t.mutation(api.files.imageUrl, { storageId: id }), String(type)).rejects.toThrow(UNSTORABLE);
    }
  });

  it('leaves a refused upload in storage, since a mutation that throws can’t delete it', async () => {
    const t = convexTest(schema, modules);
    const id = await upload(t, '<html></html>', 'text/html');
    await expect(t.mutation(api.files.imageUrl, { storageId: id })).rejects.toThrow(UNSTORABLE);
    expect(await t.run((ctx) => ctx.db.system.get(id))).not.toBeNull();
  });

  it('still says an upload that is gone was not found', async () => {
    const t = convexTest(schema, modules);
    const id = await upload(t, 'bytes', 'image/png');
    await t.run((ctx) => ctx.storage.delete(id));
    await expect(t.mutation(api.files.imageUrl, { storageId: id })).rejects.toThrow(/Upload not found/);
  });
});
