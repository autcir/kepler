import { afterEach, describe, expect, it } from 'vitest';
import { clockTime } from './chatTime';
import { clock, dayTime, hm, hourLabel, hourOpt, localeHour24, mer, range, setTimeFormat, blockTime, tshort, whenAt } from './time';

afterEach(() => setTimeFormat('12'));

describe('time format', () => {
  it('reads 12 hour times', () => {
    setTimeFormat('12');
    expect([clock(13 * 60 + 5), mer(13 * 60), hm(9 * 60), hm(21 * 60 + 30, true)]).toEqual(['1:05', 'PM', '9:00 AM', '9:30 pm']);
    expect(range(9 * 60, 10 * 60 + 30)).toBe('9:00 – 10:30 AM');
    expect(range(11 * 60, 13 * 60)).toBe('11:00 AM – 1:00 PM');
    expect([tshort(14 * 60), blockTime(13 * 60 + 30), hourLabel(12), hourLabel(15)]).toEqual(['2pm', '1:30 PM', 'Noon', '3 pm']);
    expect(hourOpt()).toEqual({ hour12: true });
  });

  it('keeps a day and its time apart, so Dec 1 at 1pm never reads as Dec 11pm', () => {
    expect(dayTime('Tue, Dec 1', tshort(13 * 60))).toBe('Tue, Dec 1 · 1pm');
    expect(dayTime('Dec 1', range(13 * 60, 15 * 60))).toBe('Dec 1 · 1:00 – 3:00 PM');
    setTimeFormat('24');
    expect(dayTime('Tue, Dec 1', tshort(13 * 60))).toBe('Tue, Dec 1 · 13:00');
  });

  it('reads 24 hour times everywhere when set', () => {
    setTimeFormat('24');
    expect([clock(13 * 60 + 5), mer(13 * 60), hm(9 * 60), hm(21 * 60 + 30, true), clock(0)]).toEqual(['13:05', '', '09:00', '21:30', '00:00']);
    expect(range(11 * 60, 13 * 60)).toBe('11:00 – 13:00');
    expect([tshort(14 * 60), blockTime(13 * 60 + 30), hourLabel(12), hourLabel(0)]).toEqual(['14:00', '13:30', '12:00', '00:00']);
    expect(hourOpt()).toEqual({ hour12: false });
    const at = new Date(2026, 10, 25, 14, 32).getTime();
    expect(whenAt(at, at)).toBe('at 14:32');
    expect(clockTime(at)).toBe('14:32');
    expect(new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', ...hourOpt() })).toBe('14:32');
  });

  it('follows the language and region when automatic', () => {
    expect(localeHour24('en-US')).toBe(false);
    expect(localeHour24('de-DE')).toBe(true);
    expect(localeHour24('ja-JP')).toBe(true);
    setTimeFormat('auto', 'de-DE');
    expect(hm(13 * 60)).toBe('13:00');
    setTimeFormat('auto', 'en-US');
    expect(hm(13 * 60)).toBe('1:00 PM');
  });
});
