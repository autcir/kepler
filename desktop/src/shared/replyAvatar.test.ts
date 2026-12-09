// Your Slack reply keeps one face from the moment you send it: it's drawn with your name and picture on its connection
// (not "You" and initials when the thread has nothing of yours yet), and the server's copy takes the drawn row's key,
// so the row isn't drawn again and its avatar doesn't change. Both apps key thread rows like this thread.
import { createElement, useState } from 'react';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { selfAvatars, type ThreadMessage } from './integrations';
import { landedTs, replyAuthor, withPosted } from './outbox';
import { outgoing, sendReply } from './replies';
import { useReplies } from './replies';
import { mount, settle } from './testRoot';

vi.mock('convex/react', () => ({ ConvexReactClient: class {} }));

const SELF = { name: 'Mara Lind', avatar: 'https://avatars.example/mara-48.png' };
const theirs: ThreadMessage = { ts: '1700000000.0001', author: 'Theo Park', authorAvatar: 'https://avatars.example/theo-48.png', text: 'Can you send the deck?', files: 0 };

/** One thread as Inbox.tsx and inbox/[id].tsx draw it: rows keyed by send key, else the key a settled reply had, else ts. */
function threadOf(itemId: string, start: ThreadMessage[]) {
  let rows: { key: string; author: string; avatar?: string }[] = [];
  const Thread = () => {
    const [thread, setThread] = useState<ThreadMessage[] | null>(start);
    const [settled, setSettled] = useState<ReadonlyMap<string, string>>(() => new Map());
    const sends = useReplies(itemId, [], {
      posted: (m, drawn, key) => {
        setSettled((s) => new Map(s).set(m.ts, key));
        setThread((t) => withPosted(t ?? [], m, drawn));
      },
      sent: (t, key) => {
        const at = landedTs(thread, t);
        if (at) setSettled((s) => new Map(s).set(at, key));
        setThread(t);
      },
    }).map((r) => ({ key: r.key, m: outgoing(r) }));
    const sendOf = new Map(sends.map((s) => [s.m as ThreadMessage, s]));
    rows = [...(thread ?? []), ...sends.map((s) => s.m)].map((m) => {
      const going = sendOf.get(m);
      return { key: going ? `send:${going.key}` : settled.has(m.ts) ? `send:${settled.get(m.ts)}` : m.ts, author: m.author, ...(m.authorAvatar ? { avatar: m.authorAvatar } : {}) };
    });
    return null;
  };
  return { el: () => createElement(Thread), rows: () => rows };
}

function call() {
  const runs: ((t: ThreadMessage[] | null) => void)[] = [];
  return { run: () => new Promise<ThreadMessage[] | null>((resolve) => void runs.push(resolve)), runs };
}

describe('the face on a Slack reply you send', () => {
  it('is yours from the first frame, even when the thread has nothing of yours yet', () => {
    expect(replyAuthor([theirs], SELF)).toEqual({ author: 'Mara Lind', authorAvatar: SELF.avatar });
    expect(replyAuthor(null, SELF)).toEqual({ author: 'Mara Lind', authorAvatar: SELF.avatar });
    const mine: ThreadMessage = { ts: '1700000001.0001', author: 'Mara', authorAvatar: 'https://avatars.example/old.png', text: 'Earlier', files: 0, mine: true };
    expect(replyAuthor([theirs, mine], undefined)).toEqual({ author: 'Mara', authorAvatar: 'https://avatars.example/old.png' });
    expect(replyAuthor([theirs], undefined)).toEqual({ author: 'You' });
  });

  it('keeps its key and avatar when a quick reply\'s posted copy replaces the drawn one', async () => {
    const thread = threadOf('quick', [theirs]);
    const { run, runs } = call();
    const root = await mount(thread.el());
    const drawn: ThreadMessage = { ts: '1700000005.000', ...replyAuthor([theirs], SELF), text: 'Here it is', files: 0, mine: true };
    await act(async () => void sendReply({ key: 'k1', itemId: 'quick', drawn, body: 'Here it is', before: 0 }, {}, run, true));
    await settle();
    const before = thread.rows().at(-1);
    expect(before).toEqual({ key: 'send:k1', author: 'Mara Lind', avatar: SELF.avatar });
    await act(async () => runs[0]!([{ ts: '1700000005.0002', author: 'Mara Lind', authorAvatar: SELF.avatar, text: 'Here it is', files: 0, mine: true }]));
    await settle();
    expect(thread.rows()).toHaveLength(2);
    expect(thread.rows().at(-1)).toEqual(before);
    await root.unmount();
  });

  it('keeps its key and avatar when a reply with files settles from the thread the send read back', async () => {
    const thread = threadOf('files', [theirs]);
    const { run, runs } = call();
    const root = await mount(thread.el());
    const drawn: ThreadMessage = { ts: '1700000005.000', ...replyAuthor([theirs], SELF), text: 'Deck attached', files: 1, mine: true };
    await act(async () => void sendReply({ key: 'k2', itemId: 'files', drawn, body: 'Deck attached', before: 0 }, {}, run, false));
    await settle();
    const before = thread.rows().at(-1);
    expect(before).toEqual({ key: 'send:k2', author: 'Mara Lind', avatar: SELF.avatar });
    await act(async () => runs[0]!([theirs, { ts: '1700000006.0001', author: 'Mara Lind', authorAvatar: SELF.avatar, text: 'Deck attached', files: 1, mine: true }]));
    await settle();
    expect(thread.rows()).toHaveLength(2);
    expect(thread.rows().at(-1)).toEqual(before);
    expect(thread.rows()[0]).toMatchObject({ key: theirs.ts });
    await root.unmount();
  });

  it('lists your pictures once each, for the apps to load at startup', () => {
    expect(selfAvatars([{ me: SELF }, { me: { name: 'Mara' } }, {}, { me: SELF }])).toEqual([SELF.avatar]);
  });
});
