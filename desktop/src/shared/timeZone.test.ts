import { describe, expect, it } from 'vitest';
import { chosenZone, validZone, zoneCity, zoneLabel, zoneOffset, zoneOptions, ZONE_VALID } from './timeZone';
import { TIME_ZONES } from './timeZones';

const JAN = Date.UTC(2026, 0, 15, 12), JUL = Date.UTC(2026, 6, 15, 12);

describe('time zones', () => {
  it('lists only zones the runtime knows, once each, UTC first', () => {
    expect(TIME_ZONES[0]).toBe('UTC');
    expect(new Set(TIME_ZONES).size).toBe(TIME_ZONES.length);
    expect(TIME_ZONES.filter((tz) => !validZone(tz))).toEqual([]);
    expect(TIME_ZONES).toContain('Asia/Kolkata');
    expect(TIME_ZONES).not.toContain('Asia/Calcutta');
  });

  it('names offsets the way the picker shows them, daylight saving included', () => {
    expect(zoneOffset('America/New_York', JAN)).toBe('GMT-5');
    expect(zoneOffset('America/New_York', JUL)).toBe('GMT-4');
    expect(zoneOffset('Asia/Kolkata', JAN)).toBe('GMT+5:30');
    expect(zoneOffset('Asia/Kathmandu', JAN)).toBe('GMT+5:45');
    expect(zoneOffset('UTC', JAN)).toBe('GMT');
    expect(zoneOffset('Mars/Olympus_Mons', JAN)).toBe('');
    expect(zoneCity('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
    expect(zoneLabel('America/Denver', JAN)).toBe('Denver, GMT-7');
  });

  it('sorts west to east and finds zones by city, name or offset', () => {
    const all = zoneOptions('', JAN);
    expect(all).toHaveLength(TIME_ZONES.length);
    expect(all.every((z, i) => i === 0 || all[i - 1]!.minutes <= z.minutes)).toBe(true);
    expect(zoneOptions('new york', JAN).map((z) => z.id)).toEqual(['America/New_York']);
    expect(zoneOptions('buenos_aires', JAN).map((z) => z.id)).toEqual(['America/Argentina/Buenos_Aires']);
    expect(zoneOptions('GMT+5:30', JAN).map((z) => z.id)).toContain('Asia/Kolkata');
    expect(zoneOptions('nowhere at all', JAN)).toEqual([]);
  });

  it('picks the pinned zone over the reported one, and an empty pin means automatic', () => {
    expect(chosenZone(undefined)).toBe('UTC');
    expect(chosenZone({ deviceTimeZone: 'Europe/Berlin' })).toBe('Europe/Berlin');
    expect(chosenZone({ deviceTimeZone: 'Europe/Berlin', timeZone: '' })).toBe('Europe/Berlin');
    expect(chosenZone({ deviceTimeZone: 'Europe/Berlin', timeZone: 'Asia/Tokyo' })).toBe('Asia/Tokyo');
    expect(ZONE_VALID.timeZone!('')).toBe(true);
    expect(ZONE_VALID.deviceTimeZone!('')).toBe(false);
  });
});
