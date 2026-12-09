import { describe, expect, it } from 'vitest';
import { isProjectIcon, PROJECT_ICONS, searchProjectIcons } from './projectIcons';

describe('project icons', () => {
  it('has unique keys and accepts only known ones', () => {
    const keys = PROJECT_ICONS.map(([k]) => k);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBeGreaterThanOrEqual(80);
    expect(isProjectIcon('rocket')).toBe(true);
    expect(isProjectIcon('Rocket')).toBe(false);
    expect(isProjectIcon('')).toBe(false);
    expect(isProjectIcon('toString')).toBe(false);
  });

  it('returns every icon for an empty query', () => {
    expect(searchProjectIcons('  ')).toHaveLength(PROJECT_ICONS.length);
  });

  it('matches names, keys and keywords, case-insensitively, name matches first', () => {
    expect(searchProjectIcons('Rocket')[0]).toBe('rocket');
    expect(searchProjectIcons('pen-tool')).toEqual(['pen-tool']);
    expect(searchProjectIcons('travel')).toEqual(expect.arrayContaining(['plane', 'luggage', 'map']));
    const money = searchProjectIcons('money');
    expect(money).toContain('wallet');
    expect(money).not.toContain('rocket');
    expect(searchProjectIcons('cal')[0]).toBe('calendar');
  });

  it('requires every word to match', () => {
    expect(searchProjectIcons('pie chart')).toEqual(['pie-chart']);
    expect(searchProjectIcons('zzz')).toEqual([]);
  });
});
