import { describe, expect, it } from 'vitest';
import { botAvatarTypes } from 'bot-avatars';
import { agentFaceSeed, agentFaceState, agentFaceType, faceHash } from './agentFace';

describe('agent faces', () => {
  it('gives one agent the same face everywhere', () => {
    expect(agentFaceType('agent-42')).toBe(agentFaceType('agent-42'));
    expect(agentFaceSeed('agent-42')).toBe(agentFaceSeed('agent-42'));
  });

  it('draws from the library shapes and spreads the ids', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `agent-${i}`);
    const types = new Set(ids.map(agentFaceType));
    expect(types.size).toBeGreaterThan(3);
    for (const type of types) expect(botAvatarTypes).toContain(type);
  });

  it('keeps the seed inside 0 and 1', () => {
    for (const id of ['', 'a', 'agent-1', '0b7c1e3a-4dc1-4c0b-9d7f-aaaaaaaaaaaa']) {
      const seed = agentFaceSeed(id);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThan(1);
    }
  });

  it('hashes ids to different numbers', () => {
    expect(faceHash('agent-1')).not.toBe(faceHash('agent-2'));
  });

  it('turns a status into the bot animation', () => {
    expect(agentFaceState('running')).toBe('working');
    expect(agentFaceState('awaiting_approval')).toBe('working');
    expect(agentFaceState('offline')).toBe('sleeping');
    expect(agentFaceState('error')).toBe('sleeping');
    expect(agentFaceState('idle')).toBe('default');
    expect(agentFaceState(undefined)).toBe('default');
  });
});
