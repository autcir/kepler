// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import { api, internal } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

describe('time zone prefs', () => {
  it('work in the pinned zone, else the device zone, else the calendar zone, else UTC', async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(internal.prefs.zoneFor, {})).toBe('UTC');
    expect(await t.query(internal.prefs.zoneFor, { fallback: 'Europe/Berlin' })).toBe('Europe/Berlin');
    await t.mutation(api.prefs.set, { name: 'deviceTimeZone', value: 'America/Denver' });
    expect(await t.query(internal.prefs.zoneFor, { fallback: 'Europe/Berlin' })).toBe('America/Denver');
    await t.mutation(api.prefs.set, { name: 'timeZone', value: 'Asia/Tokyo' });
    expect(await t.query(internal.prefs.zoneFor, { fallback: 'Europe/Berlin' })).toBe('Asia/Tokyo');
    await t.mutation(api.prefs.set, { name: 'timeZone', value: '' });
    expect(await t.query(internal.prefs.zoneFor, { fallback: 'Europe/Berlin' })).toBe('America/Denver');
    expect(await t.query(api.prefs.get, {})).toEqual({ deviceTimeZone: 'America/Denver', timeZone: '' });
  });

  it('fall back to UTC for a calendar zone the runtime does not know', async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(internal.prefs.zoneFor, { fallback: 'Mars/Olympus_Mons' })).toBe('UTC');
  });

  it('refuse a zone the runtime does not know, and an empty device zone', async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(api.prefs.set, { name: 'timeZone', value: 'Mars/Olympus_Mons' })).rejects.toThrow(/Unknown setting/);
    await expect(t.mutation(api.prefs.set, { name: 'deviceTimeZone', value: '' })).rejects.toThrow(/Unknown setting/);
    await expect(t.mutation(api.prefs.set, { name: 'deviceTimeZone', value: 'x'.repeat(65) })).rejects.toThrow(/Unknown setting/);
    expect(await t.query(api.prefs.get, {})).toEqual({});
  });
});
