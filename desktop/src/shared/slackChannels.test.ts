import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChannelList } from './channelTags';
import { CHANNELS_FRESH, channelsState, forgetChannels, loadChannels } from './slackChannels';

const list: ChannelList = { channels: [{ id: 'C1', name: 'marketing' }, { id: 'G2', name: 'leads', private: true }] };
const settle = () => new Promise((r) => setTimeout(r, 0));

afterEach(forgetChannels);

describe('the # picker keeps the channel list instead of asking Slack each time', () => {
  it('loads once, then answers from the kept list until it is CHANNELS_FRESH old, and refreshes in the background after', async () => {
    const source = { scope: 'a', slackChannels: vi.fn(async () => list) };
    loadChannels(source, 1_000);
    expect(channelsState(source)).toEqual({ list: null, loading: true, error: null });
    loadChannels(source, 1_000);
    await settle();
    expect(channelsState(source)).toEqual({ list, loading: false, error: null });
    for (let i = 0; i < 20; i++) loadChannels(source, 1_000 + i * 1_000);
    expect(source.slackChannels).toHaveBeenCalledTimes(1);
    const joined: ChannelList = { channels: [...list.channels, { id: 'C3', name: 'new-room' }] };
    source.slackChannels.mockResolvedValueOnce(joined);
    loadChannels(source, 1_000 + CHANNELS_FRESH);
    expect(channelsState(source)).toMatchObject({ list, loading: true });
    await settle();
    expect(source.slackChannels).toHaveBeenCalledTimes(2);
    expect(channelsState(source).list).toEqual(joined);
  });

  it('keeps the old list when a refresh fails and tries again on the next ask; each backend has its own', async () => {
    const source = { scope: 'a', slackChannels: vi.fn(async () => list) };
    loadChannels(source, 0);
    await settle();
    source.slackChannels.mockRejectedValueOnce(new Error('Slack users.conversations: ratelimited'));
    loadChannels(source, CHANNELS_FRESH);
    await settle();
    expect(channelsState(source)).toMatchObject({ list, loading: false });
    expect(channelsState(source).error).toContain('ratelimited');
    loadChannels(source, CHANNELS_FRESH + 1);
    await settle();
    expect(source.slackChannels).toHaveBeenCalledTimes(3);
    expect(channelsState({ scope: 'b' })).toEqual({ list: null, loading: false, error: null });
  });
});
