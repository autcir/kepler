import { expect, test } from 'vitest';
import { permissionCommand, timeLeft } from './permission';

test('the command speaks both languages, and anything else is a message', () => {
  expect(permissionCommand('/permissions')).toEqual({ level: null, unknown: '' });
  expect(permissionCommand(' /permessi  Fa da  solo ')).toEqual({ level: 'act', unknown: '' });
  expect(permissionCommand('/permissions no brakes')?.level).toBe('free');
  expect(permissionCommand('/permessi tutto')).toEqual({ level: null, unknown: 'tutto' });
  expect(permissionCommand('/permissionsx')).toBeNull();
  expect(permissionCommand('what are /permissions')).toBeNull();
});

test('the time left ends at zero', () => {
  const now = Date.parse('2030-01-01T00:00:00Z');
  expect(timeLeft('2030-01-01T08:00:00Z', now)).toBe('8 h 0 min');
  expect(timeLeft('2030-01-01T00:00:30Z', now)).toBe('1 min');
  expect(timeLeft('2030-01-01T00:00:00Z', now)).toBeNull();
  expect(timeLeft(null, now)).toBeNull();
});
