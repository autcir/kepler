import { describe, expect, it } from 'vitest';
import {
  INITIAL_REALTIME_STATUS,
  realtimeDetail,
  reduceRealtime,
  type RealtimeEvent,
  type RealtimeStatus,
} from './realtimeStatus';

function run(events: RealtimeEvent[], from: RealtimeStatus = INITIAL_REALTIME_STATUS): RealtimeStatus {
  return events.reduce(reduceRealtime, from);
}

describe('reduceRealtime', () => {
  it('starts idle and not connected', () => {
    expect(INITIAL_REALTIME_STATUS).toEqual({ connected: false, phase: 'idle', attempt: 0 });
  });

  it('connects and opens', () => {
    expect(run([{ type: 'connect' }]).phase).toBe('connecting');
    expect(run([{ type: 'connect' }, { type: 'open' }])).toEqual({ connected: true, phase: 'open', attempt: 0 });
  });

  it('exposes the phase, the attempt and the last error of a failed connection', () => {
    const failed = run([{ type: 'connect' }, { type: 'error', message: 'HTTP 503' }]);
    expect(failed).toEqual({ connected: false, phase: 'backoff', attempt: 1, lastError: 'HTTP 503' });
  });

  it('counts consecutive failures and keeps the latest error while it retries', () => {
    const state = run([
      { type: 'connect' },
      { type: 'error', message: 'HTTP 503' },
      { type: 'retry' },
      { type: 'error', message: 'timeout' },
      { type: 'retry' },
    ]);
    expect(state).toMatchObject({ connected: false, phase: 'connecting', attempt: 2, lastError: 'timeout' });
  });

  it('resets the attempts and the error once the stream opens again', () => {
    const state = run([{ type: 'error', message: 'boom' }, { type: 'retry' }, { type: 'open' }]);
    expect(state).toEqual({ connected: true, phase: 'open', attempt: 0 });
    expect(state.lastError).toBeUndefined();
  });

  it('never reports a failure without a reason', () => {
    expect(run([{ type: 'error' }]).lastError).toContain('without an error message');
    expect(run([{ type: 'error', message: '   ' }]).lastError).toContain('without an error message');
  });

  it('bounds and flattens a long, multi-line error', () => {
    const state = run([{ type: 'error', message: `line one\nline two ${'x'.repeat(500)}` }]);
    expect(state.lastError?.length).toBe(200);
    expect(state.lastError).not.toContain('\n');
  });

  it('marks a closed stream as not connected and keeps what it knew', () => {
    const state = run([{ type: 'error', message: 'boom' }, { type: 'close' }]);
    expect(state).toMatchObject({ connected: false, phase: 'closed', attempt: 1, lastError: 'boom' });
  });

  it('does not change the state it was given', () => {
    const before: RealtimeStatus = { connected: true, phase: 'open', attempt: 0 };
    const copy = { ...before };
    reduceRealtime(before, { type: 'error', message: 'boom' });
    expect(before).toEqual(copy);
  });
});

describe('realtimeDetail', () => {
  it('has nothing to explain while the stream is open', () => {
    expect(realtimeDetail({ connected: true, phase: 'open', attempt: 0 })).toBeNull();
  });

  it('hands a failed stream to the diagnosis with phase, attempt and error', () => {
    const state = run([{ type: 'error', message: 'HTTP 503' }]);
    expect(realtimeDetail(state)).toEqual({ phase: 'backoff', attempt: 1, lastError: 'HTTP 503' });
  });

  it('leaves the error out when there is none', () => {
    expect(realtimeDetail(run([{ type: 'connect' }]))).toEqual({ phase: 'connecting', attempt: 0 });
  });
});
