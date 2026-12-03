import { describe, expect, it } from 'vitest';
import { notifiesAbout, notifyOff, validNotifyOff, withSource } from './notifySources';
import { CANVAS } from './canvasAgent';

describe('notify sources', () => {
  it('read the stored value, ignoring sources this build does not know', () => {
    expect([...notifyOff(undefined)]).toEqual([]);
    expect([...notifyOff({ notifyOff: 'asana,email,sessions' })]).toEqual(['asana', 'sessions']);
    expect(notifiesAbout(notifyOff({ notifyOff: 'slack' }), 'slack')).toBe(false);
    expect(notifiesAbout(notifyOff({ notifyOff: 'slack' }), CANVAS)).toBe(true);
  });

  it('write one order whichever device flips a switch', () => {
    expect(withSource(new Set(['sessions']), 'slack', false)).toBe('slack,sessions');
    expect(withSource(new Set(['slack', 'sessions']), 'slack', true)).toBe('sessions');
    expect(withSource(new Set(), 'asana', true)).toBe('');
    expect([validNotifyOff(''), validNotifyOff(`${CANVAS},asana`), validNotifyOff('slack,'), validNotifyOff('push')]).toEqual([true, true, false, false]);
  });
});
