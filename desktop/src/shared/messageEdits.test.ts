import { describe, expect, it } from 'vitest';
import type { InboxComment, ThreadMessage } from './integrations';
import { canChangeComment, canChangeMessage, commentsWith, optimistic, restoreMessage, settledComments, threadWith } from './messageEdits';

const msg = (ts: string, text: string, extra: Partial<ThreadMessage> = {}): ThreadMessage => ({ ts, author: 'Mara', text, files: 0, ...extra });

/** A tiny state cell standing in for React's setState. */
function cell<T>(value: T) {
  const c = { value, update: (f: (cur: T) => T) => void (c.value = f(c.value)) };
  return c;
}

describe('who can change a message', () => {
  it('lets you change only messages the backend marked yours, and your own Asana comments', () => {
    expect(canChangeMessage(msg('1', 'a', { mine: true, editable: true }))).toBe(true);
    expect(canChangeMessage(msg('1', 'a', { mine: true }))).toBe(false);
    expect(canChangeMessage(msg('1', 'a'))).toBe(false);
    expect(canChangeComment({ gid: 'S1', mine: true })).toBe(true);
    expect(canChangeComment({ mine: true })).toBe(false);
    expect(canChangeComment({ gid: 'S2' })).toBe(false);
  });
});

describe('optimistic edits', () => {
  const thread = [msg('1', 'first', { mine: true, editable: true }), msg('2', 'second', { author: 'Ana' })];

  it('shows the edit at once and then takes the provider’s version', async () => {
    const state = cell<ThreadMessage[] | null>(thread);
    let seen: ThreadMessage[] | null = null;
    const ok = await optimistic(state.update, (t) => t && threadWith(t, '1', 'fixed'), (t) => t && restoreMessage(t, thread, '1'), async () => {
      seen = state.value;
      return [msg('1', 'fixed', { edited: true, editable: true }), thread[1]!];
    }, () => undefined);
    expect(ok).toBe(true);
    expect(seen![0]).toMatchObject({ text: 'fixed', edited: true });
    expect(state.value![0]).toMatchObject({ text: 'fixed', edited: true });
  });

  it('keeps the change when the provider returns nothing to replace it', async () => {
    const state = cell<ThreadMessage[] | null>(thread);
    await optimistic(state.update, (t) => t && threadWith(t, '1', null), (t) => t && restoreMessage(t, thread, '1'), async () => null, () => undefined);
    expect(state.value!.map((m) => m.ts)).toEqual(['2']);
  });

  it('rolls an edit back and reports the error when the provider refuses', async () => {
    const state = cell<ThreadMessage[] | null>(thread);
    const errors: unknown[] = [];
    const ok = await optimistic(state.update, (t) => t && threadWith(t, '1', 'fixed'), (t) => t && restoreMessage(t, thread, '1'), async () => {
      state.update((t) => t && [...t, msg('3', 'a new reply', { author: 'Ana' })]);
      throw new Error('edit_window_closed');
    }, (e) => errors.push(e));
    expect(ok).toBe(false);
    expect(errors).toHaveLength(1);
    expect(state.value!.map((m) => [m.ts, m.text, m.edited ?? false])).toEqual([['1', 'first', false], ['2', 'second', false], ['3', 'a new reply', false]]);
  });

  it('puts a deleted message back in its place when the delete fails', async () => {
    const state = cell<ThreadMessage[] | null>(thread);
    await optimistic(state.update, (t) => t && threadWith(t, '1', null), (t) => t && restoreMessage(t, thread, '1'), async () => Promise.reject(new Error('nope')), () => undefined);
    expect(state.value!.map((m) => m.ts)).toEqual(['1', '2']);
  });
});

describe('pending Asana comment changes', () => {
  const comments: InboxComment[] = [{ gid: 'S1', author: 'Mara', text: 'old', createdAt: 1, mine: true }, { gid: 'S2', author: 'Ana', text: 'ok', createdAt: 2 }];

  it('shows edits and hides deletes until Asana confirms them', () => {
    expect(commentsWith(comments, { S1: 'new' }).map((c) => [c.text, c.edited ?? false])).toEqual([['new', true], ['ok', false]]);
    expect(commentsWith(comments, { S1: null }).map((c) => c.gid)).toEqual(['S2']);
  });

  it('drops a pending change once the item shows it, and rolls back by dropping it on failure', async () => {
    const pending = { S1: 'new' };
    expect(settledComments(pending, comments)).toBe(pending);
    expect(settledComments(pending, [{ ...comments[0]!, text: 'new', edited: true }, comments[1]!])).toEqual({});
    expect(settledComments({ S1: null }, [comments[1]!])).toEqual({});
    const state = cell<Record<string, string | null>>({});
    await optimistic(state.update, (p) => ({ ...p, S1: 'new' }), (p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== 'S1')), async () => Promise.reject(new Error('403')), () => undefined);
    expect(commentsWith(comments, state.value)[0]!.text).toBe('old');
  });
});
