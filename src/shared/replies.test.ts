// Regression tests for a Slack reply that fails after you leave its thread, and for an Asana comment (it is drawn
// at once, and the box is free while it goes). Both apps draw their replies from shared/replies.
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ThreadMessage } from './integrations';
import { outgoing, repliesOf, sendReply, takeReplyRestore, useReplies, type ReplySend } from './replies';
import { act } from 'react';
import { mount, settle } from './testRoot';

vi.mock('convex/react', () => ({ ConvexReactClient: class {} }));

const drawnOf = (key: string, text: string): ThreadMessage => ({ ts: 'local-' + key, author: 'You', text, files: 0, mine: true });
const row = (itemId: string, key: string, text: string): Omit<ReplySend, 'state' | 'since'> => ({ key, itemId, drawn: drawnOf(key, text), body: text, before: 0 });

/** A send that waits for the test to answer it. */
function call() {
  const runs: { resolve: (t: ThreadMessage[] | null) => void; reject: (e: Error) => void }[] = [];
  const run = vi.fn(() => new Promise<ThreadMessage[] | null>((resolve, reject) => void runs.push({ resolve, reject })));
  return { run, runs };
}

/** An item's thread as the apps draw it: the replies on their way, each with its line, and Retry and Edit when failed. */
function threadOf(itemId: string, mine: () => string[] = () => [], posted = vi.fn()) {
  let lines: { text: string; state: string; retry?: () => void; edit?: () => void }[] = [];
  const Thread = () => {
    lines = useReplies(itemId, mine(), { posted, sent: () => undefined }).map((r) => {
      const m = outgoing(r);
      return { text: m.text, state: m.send.state, ...(m.send.state === 'failed' ? { retry: m.send.retry, edit: m.send.edit } : {}) };
    });
    return null;
  };
  return { el: () => createElement(Thread), lines: () => lines.map((l) => l.text + ' · ' + l.state), line: (i: number) => lines[i]!, posted };
}

describe('a Slack reply that fails after you leave its thread', () => {
  it('is drawn as failed when you come back, with its text, and Retry sends it', async () => {
    const thread = threadOf('slack1');
    const { run, runs } = call();
    let root = await mount(thread.el());
    await act(async () => { void sendReply(row('slack1', 'r1', 'Here you go, deck is in the launch folder'), { text: 'Here you go, deck is in the launch folder' }, run, true); });
    await settle();
    expect(thread.lines()).toEqual(['Here you go, deck is in the launch folder · sending']);
    await root.unmount();

    await act(async () => { runs[0]!.reject(new Error('channel_not_found')); });
    await settle();
    root = await mount(thread.el());
    expect(thread.lines()).toEqual(['Here you go, deck is in the launch folder · failed']);

    await act(async () => { thread.line(0).retry!(); });
    await settle();
    expect(run).toHaveBeenCalledTimes(2);
    expect(thread.lines()).toEqual(['Here you go, deck is in the launch folder · sending']);
    const copy: ThreadMessage = { ts: '1700000000.0001', author: 'You', text: 'Here you go, deck is in the launch folder', files: 0, mine: true };
    await act(async () => { runs[1]!.resolve([copy]); });
    await settle();
    expect(thread.posted).toHaveBeenCalledWith(copy, drawnOf('r1', 'Here you go, deck is in the launch folder'), 'r1');
    expect(thread.lines()).toEqual([]);
    await root.unmount();
  });

  it('Edit on a failed reply gives its text back to the box and takes it out of the thread', async () => {
    const thread = threadOf('slack2');
    const { run, runs } = call();
    const root = await mount(thread.el());
    await act(async () => { void sendReply(row('slack2', 'r2', 'Typo here'), { text: 'Typo here', files: ['a.png'] }, run, true); });
    await act(async () => { runs[0]!.reject(new Error('not_in_channel')); });
    await settle();
    await act(async () => { thread.line(0).edit!(); });
    await settle();
    expect(thread.lines()).toEqual([]);
    expect(takeReplyRestore('slack2')).toEqual({ text: 'Typo here', files: ['a.png'] });
    expect(takeReplyRestore('slack2')).toBeUndefined();
    await root.unmount();
  });
});

describe('an Asana comment', () => {
  it('is drawn the moment you send it, shows sent once Asana has it, and goes when the task shows it', async () => {
    let mine: string[] = [];
    const thread = threadOf('asana1', () => mine);
    const { run, runs } = call();
    const root = await mount(thread.el());
    let going!: Promise<void>;
    await act(async () => { going = sendReply(row('asana1', 'c1', 'Looks good, shipping Monday'), { text: 'Looks good, shipping Monday' }, run, false); });
    await settle();
    expect(thread.lines()).toEqual(['Looks good, shipping Monday · sending']);
    await act(async () => { runs[0]!.resolve(null); });
    await going;
    await settle();
    expect(thread.lines()).toEqual(['Looks good, shipping Monday · sent']);
    mine = ['Looks good, shipping Monday'];
    await root.render(thread.el());
    await settle();
    expect(thread.lines()).toEqual([]);
    expect(repliesOf('asana1')).toHaveLength(0);
    await root.unmount();
  });

  it('lets a second comment go while the first is still on its way', async () => {
    const thread = threadOf('asana2');
    const { run } = call();
    const root = await mount(thread.el());
    await act(async () => { void sendReply(row('asana2', 'c2', 'First'), { text: 'First' }, run, false); });
    await act(async () => { void sendReply(row('asana2', 'c3', 'Second'), { text: 'Second' }, run, false); });
    await settle();
    expect(run).toHaveBeenCalledTimes(2);
    expect(thread.lines()).toEqual(['First · sending', 'Second · sending']);
    await root.unmount();
  });
});
