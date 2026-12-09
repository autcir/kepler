import { describe, expect, it } from 'vitest';
import { sendLanded } from './captains';

describe('a message sent to a Captain', () => {
  it('stays on screen until the transcript shows it as a new message of yours', () => {
    const p = { text: '  Ship it  ', before: ['m1'] };
    expect(sendLanded(p, [{ id: 'm1', mine: true, text: 'Ship it', at: 1 }])).toBe(false);
    expect(sendLanded(p, [{ id: 'm2', mine: false, text: 'Ship it', at: 2 }])).toBe(false);
    expect(sendLanded(p, [{ id: 'm2', mine: true, text: 'Ship it', at: 2 }])).toBe(true);
  });
});
