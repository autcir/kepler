import { describe, expect, it } from 'vitest';
import { BREAK_GAP, chatDay, clockTime, timeBreaks } from './chatTime';

const at = (d: string, h: number, m = 0) => new Date(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
const now = at('2026-10-22', 17);

describe('chat time, Document style', () => {
  it('reads a message time as a 12-hour clock', () => {
    expect(clockTime(at('2026-10-22', 13, 7))).toBe('1:07 PM');
    expect(clockTime(at('2026-10-22', 0, 30))).toBe('12:30 AM');
    expect(clockTime(at('2026-10-22', 12))).toBe('12:00 PM');
  });

  it('names the day as Today, Yesterday, a weekday within the week, else the date', () => {
    expect(chatDay(at('2026-10-22', 9), now)).toBe('Today');
    expect(chatDay(at('2026-10-21', 23), now)).toBe('Yesterday');
    expect(chatDay(at('2026-10-18', 9), now)).toBe('Sunday');
    expect(chatDay(at('2026-10-12', 9), now)).toBe('Oct 12');
    expect(chatDay(at('2025-12-30', 9), now)).toBe('Dec 30, 2025');
  });

  it('puts a divider on the first message and after a quiet gap only, with the day when it changed', () => {
    const times = [at('2026-10-21', 16), at('2026-10-21', 16, 5), at('2026-10-22', 13, 7), at('2026-10-22', 13, 11), at('2026-10-22', 13, 56)];
    expect(timeBreaks(times, now)).toEqual(['Yesterday 4:00 PM', null, 'Today 1:07 PM', null, '1:56 PM']);
  });

  it('keeps a message exactly one gap later in the same run', () => {
    const t = at('2026-10-22', 10);
    expect(timeBreaks([t, t + BREAK_GAP, t + 2 * BREAK_GAP + 1], now)).toEqual(['Today 10:00 AM', null, '10:40 AM']);
  });

  it('has nothing to mark in an empty chat', () => {
    expect(timeBreaks([], now)).toEqual([]);
  });
});
