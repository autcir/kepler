import { describe, expect, it } from 'vitest';
import type { ThreadMessage } from './integrations';
import { drawsReply, itemMessage, keepPosted, mediaFor, rememberMedia, sendLine, SENDING_LINE_DELAY_MS, withoutFilesLine, withPosted } from './outbox';
import { CANVAS } from './canvasAgent';

const msg = (ts: string, text: string, extra: Partial<ThreadMessage> = {}): ThreadMessage => ({ ts, author: 'Ana', text, files: 0, ...extra });

describe('a message of yours on its way', () => {
  it('stays quiet while it is quick, says Sending… once it takes a moment, and says why it failed', () => {
    expect(sendLine({ state: 'sending' }, 0)).toBeNull();
    expect(sendLine({ state: 'sending' }, SENDING_LINE_DELAY_MS)).toBe('Sending…');
    expect(sendLine({ state: 'sent' }, 60_000)).toBeNull();
    expect(sendLine({ state: 'failed', error: 'Slack said no.' }, 0)).toBe('Not sent. Slack said no.');
    expect(sendLine({ state: 'failed' }, 0)).toBe('Not sent.');
  });

  it('settles a quick Slack reply into the thread at its ts, with the drawn copy’s name and avatar', () => {
    const thread = [msg('100.1', 'can you look?'), msg('100.3', 'later one')];
    const posted = { ts: '100.2', author: 'You', text: 'On it', files: 0, mine: true };
    const next = withPosted(thread, posted, { author: 'Mara', authorAvatar: 'https://a/mara.png' });
    expect(next.map((m) => m.ts)).toEqual(['100.1', '100.2', '100.3']);
    expect(next[1]).toMatchObject({ author: 'Mara', authorAvatar: 'https://a/mara.png', text: 'On it', mine: true });
    expect(withPosted(next, { ...posted, author: 'Mara' }).filter((m) => m.ts === '100.2')).toHaveLength(1);
  });

  it('keeps a reply you just posted when a read from before it comes back without it', () => {
    const mine = msg('1700000010.0001', 'On it', { mine: true });
    const current = [msg('1700000000.0001', 'can you look?'), mine];
    expect(keepPosted([msg('1700000000.0001', 'can you look?')], current, 1700000009_000).map((m) => m.ts)).toEqual(['1700000000.0001', '1700000010.0001']);
    expect(keepPosted([msg('1700000000.0001', 'can you look?')], current, 1700000011_000)).toHaveLength(1);
    expect(keepPosted(current, current, 0)).toHaveLength(2);
  });

  it('draws a Slack reply and empties the box at once, even before the thread has loaded; an Asana comment waits', () => {
    expect(drawsReply('slack')).toBe(true);
    expect(drawsReply(CANVAS)).toBe(true);
    expect(drawsReply('asana')).toBe(false);
  });

  it('settles a reply that posts before the thread loads beside the message it answers, then keeps it through the first read', () => {
    const item = { externalId: 'T1:U1:C1:1700000000.0001', author: 'Theo', authorAvatar: 'https://a/theo.png', body: 'can you look?' };
    expect(itemMessage(item)).toEqual({ ts: '1700000000.0001', author: 'Theo', authorAvatar: 'https://a/theo.png', text: 'can you look?', files: 0 });
    const posted = { ts: '1700000010.0001', author: 'Mara', text: 'On it', files: 0, mine: true };
    const shown = withPosted([itemMessage(item)], posted);
    expect(shown.map((m) => m.ts)).toEqual(['1700000000.0001', '1700000010.0001']);
    const stale = [msg('1699999000.0001', 'thread start'), msg('1700000000.0001', 'can you look?')];
    expect(keepPosted(stale, shown, 1700000009_000).map((m) => m.text)).toEqual(['thread start', 'can you look?', 'On it']);
    expect(keepPosted([...stale, posted], shown, 1700000009_000).filter((m) => m.mine)).toHaveLength(1);
  });

  it('keeps the photos you attached on the message after the server copy, which has only a 📎 line, replaces it', () => {
    const media = [{ name: 'shot.png', url: 'blob:1', video: false }, { name: 'clip.mov', url: 'blob:2', video: true }];
    rememberMedia(`${CANVAS}:c:1`, 'look at these', media);
    expect(withoutFilesLine('look at these\n\n📎 2 attachments')).toBe('look at these');
    expect(mediaFor(`${CANVAS}:c:1`, 'look at these\n\n📎 2 attachments')).toEqual(media);
    expect(mediaFor(`${CANVAS}:c:2`, 'look at these')).toBeUndefined();
  });
});
