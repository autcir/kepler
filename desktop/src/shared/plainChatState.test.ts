import { describe, expect, it } from 'vitest';
import { plainChatState, plainWaiting } from './agentsPanel';
import { attention } from './attention';
import { plainNotices } from './inboxNotice';

// A plain chat's row state in the agent chats' terms, so the Mac and the phone draw it with the same ChatBadge.
describe('plainChatState', () => {
  const read = 1_000;
  it('is working while its reply runs, and stale once that reply stalled', () => {
    expect(plainChatState({ working: true, readAt: read })).toEqual({ state: 'working', unread: false });
    expect(plainChatState({ working: false, stalled: true, readAt: read })).toEqual({ state: 'stale', unread: false });
  });

  it('is unread when a reply finished after you last opened the chat, and read after', () => {
    expect(plainChatState({ working: false, repliedAt: 2_000, readAt: read })).toEqual({ state: 'ready', unread: true });
    expect(plainChatState({ working: false, repliedAt: 2_000, readAt: 2_500 })).toEqual({ state: 'ready', unread: false });
  });

  it('is failed when that reply errored, until you open the chat', () => {
    expect(plainChatState({ working: false, repliedAt: 2_000, failed: true, readAt: read })).toEqual({ state: 'needs', need: 'failed', unread: false });
    expect(plainChatState({ working: false, repliedAt: 2_000, failed: true, readAt: 3_000 })).toEqual({ state: 'ready', unread: false });
  });

  it('reads a chat from before read state existed as read', () => {
    expect(plainChatState({ working: false, repliedAt: 2_000 })).toEqual({ state: 'ready', unread: false });
    expect(plainChatState({ working: false })).toEqual({ state: 'ready', unread: false });
  });

  it('counts failed and unread chats toward the Agents counter and the badge, never working or stale ones', () => {
    const chats = [
      { working: false, repliedAt: 2_000, readAt: read },
      { working: false, repliedAt: 2_000, failed: true, readAt: read },
      { working: true, readAt: read },
      { working: false, stalled: true, readAt: read },
      { working: false, repliedAt: 2_000, readAt: 3_000 },
    ];
    expect(chats.map(plainWaiting)).toEqual([true, true, false, false, false]);
    expect(attention([], [], [], chats)).toEqual({ inbox: 0, canvas: 0, captains: 0, chats: 2, agents: 2, badge: 2 });
  });
});

describe('plainNotices', () => {
  it('names the chat and its reply, and opens the plain chat', () => {
    expect(plainNotices([{ _id: 'c1', title: 'Rogue armor', line: 'Tier 1 costs **1,000** honor.' }, { _id: 'c2', title: 'Web search', failed: true }])).toEqual([
      { id: 'c1', title: 'Chat replied · Rogue armor', body: 'Tier 1 costs 1,000 honor.', chat: 'plain:c1' },
      { id: 'c2', title: 'Chat failed · Web search', body: 'Web search', chat: 'plain:c2' },
    ]);
  });
});
