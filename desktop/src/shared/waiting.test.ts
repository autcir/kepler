import { describe, expect, it } from 'vitest';
import { agentWaiting, canvasWaiting, captainWaiting } from './waiting';
import { CANVAS_NAME } from './canvasAgent';

describe('the waiting line above a composer', () => {
  it('shows while yoji Agent has a turn in flight or a send that has not landed, and hides once the reply arrives', () => {
    expect(agentWaiting(true, false)).toBe(true);
    expect(agentWaiting(false, true)).toBe(true);
    expect(agentWaiting(false, false)).toBe(false);
  });

  it('shows while a Captain is working or a send has not landed, and hides once the reply is in the transcript', () => {
    expect(captainWaiting('working', 0)).toBe(true);
    expect(captainWaiting('idle', 1)).toBe(true);
    expect(captainWaiting('waiting', 0)).toBe(false);
    expect(captainWaiting('idle', 0)).toBe(false);
    expect(captainWaiting(undefined, 0)).toBe(false);
  });

  it(`shows while an ${CANVAS_NAME} turn is working or a send is on its way, and hides when the reply lands`, () => {
    expect(canvasWaiting({ kind: 'working' }, false)).toBe(true);
    expect(canvasWaiting({ kind: 'sending' }, false)).toBe(true);
    expect(canvasWaiting(null, true)).toBe(true);
    expect(canvasWaiting({ kind: 'stale' }, false)).toBe(false);
    expect(canvasWaiting({ kind: 'unpicked' }, false)).toBe(false);
    expect(canvasWaiting(null, false)).toBe(false);
  });
});
