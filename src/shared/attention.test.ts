import { describe, expect, it } from 'vitest';
import { attention, handledSet, noticeHandled, noticeItems, pushedHandled } from './attention';
import type { Captain } from './captains';
import { inboxNotices } from './inboxNotice';
import type { InboxItem } from './integrations';
import { CANVAS, CANVAS_NAME } from './canvasAgent';

const row = (id: string, extra: Partial<InboxItem> = {}): InboxItem => ({
  _id: id, provider: 'slack', connectionId: 'c', externalId: id, kind: 'mention', title: id, body: id, author: 'Ana', context: '#design', url: 'https://slack.com', createdAt: 1, read: false, archived: false, ...extra,
});
const turn = (chat: string, extra: Partial<InboxItem> = {}) => row(chat, { provider: CANVAS, kind: 'ready', [CANVAS]: { canvasId: 'cv', chatId: chat, outputs: [] } as never, ...extra });
const cap = (id: string, extra: Partial<Captain> = {}): Captain => ({ id, name: id, color: '#000', avatar: { emoji: '⭐' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0, ...extra });

describe('attention', () => {
  it(`adds Inbox unread, ${CANVAS_NAME} chats that want you and Captains you have not cleared into the badge`, () => {
    const a = attention([row('a'), row('b', { read: true }), row('c', { archived: true })], [turn('x'), turn('y', { read: true })], [cap('k', { needsYou: true }), cap('l', { crewNeedsYou: 2, cleared: true }), cap('m')]);
    expect(a).toEqual({ inbox: 1, canvas: 1, captains: 1, chats: 0, agents: 2, badge: 3 });
  });

  it(`leaves archived ${CANVAS_NAME} chats out`, () => {
    expect(attention([], [turn('x', { archived: true })], []).canvas).toBe(0);
  });
});

describe('handled notifications', () => {
  it('finds the items a notification stands for, summaries included', () => {
    expect(noticeItems({ id: 'a' })).toEqual(['a']);
    expect(noticeItems({ id: 'a', ids: ['a', 'b', 7] })).toEqual(['a', 'b']);
    expect(noticeItems(null)).toEqual([]);
    const fresh = ['a', 'b', 'c', 'd'].map((id) => row(id));
    expect(inboxNotices(fresh)[0]).toMatchObject({ id: 'a', ids: ['a', 'b', 'c', 'd'] });
    expect(inboxNotices(fresh.slice(0, 1))[0]?.ids).toBeUndefined();
  });

  it('takes a notification down only once every item in it is read or archived', () => {
    const handled = handledSet(['b'], [row('a', { read: true }), row('c')]);
    expect(noticeHandled(['a'], handled)).toBe(true);
    expect(noticeHandled(['b'], handled)).toBe(true);
    expect(noticeHandled(['a', 'c'], handled)).toBe(false);
    expect(noticeHandled([], handled)).toBe(false);
  });

  it('keeps a notification whose item the device has not loaded yet', () => {
    expect(noticeHandled(['new'], handledSet([], [row('a', { read: true })]))).toBe(false);
  });

  it('reads the handled ids from a background push however iOS wraps them', () => {
    expect(pushedHandled({ data: { handled: ['a'] } })).toEqual(['a']);
    expect(pushedHandled({ data: { dataString: JSON.stringify({ handled: ['b'] }) } })).toEqual(['b']);
    expect(pushedHandled({ data: { body: { handled: ['c', 3] } }, aps: {} })).toEqual(['c']);
    expect(pushedHandled({ data: { body: '{"handled":["d"]}' } })).toEqual(['d']);
    expect(pushedHandled({ notification: { request: { content: { data: { handled: ['e'] } } } } })).toEqual(['e']);
    expect(pushedHandled({ data: {} })).toEqual([]);
    expect(pushedHandled(null)).toEqual([]);
  });
});
