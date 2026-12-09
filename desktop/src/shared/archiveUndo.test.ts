import { ConvexError } from 'convex/values';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { Chat } from './agents';
import type { Captain } from './captains';
import type { InboxItem, IntegrationsSource } from './integrations';
import { archiveCaptainUndoable, archiveCapyChatUndoable, archiveChatUndoable, ARCHIVE_GUARD_MS, createArchiveGuard, neighbourOf, type ArchiveUndoUi } from './archiveUndo';
import { CANVAS } from './canvasAgent';

const cap = (id: string, extra: Partial<Captain> = {}): Captain => ({ id, name: id[0]!.toUpperCase() + id.slice(1), color: '#000', avatar: { emoji: '⭐' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0, ...extra });
let turns = 0;
const turn = (read: boolean) => ({ _id: 't' + ++turns, read }) as unknown as InboxItem;
const chat = (extra: Partial<Chat> = {}): Chat => ({ key: `${CANVAS}:cv:ch`, ref: { canvasId: 'cv', chatId: 'ch' }, title: 'App-icon set', turns: [turn(true)], ...extra }) as Chat;

let stack: (() => Promise<boolean>)[];
let ui: ArchiveUndoUi & { invalidateToastUndo: Mock<() => void>; archived: Mock<(name: string) => void>; failed: Mock<(text: string) => void> };
const undo = () => stack.pop()!();
type Calls = { clearCaptain: Mock; pinCaptain: Mock; archiveChat: Mock; pinChat: Mock; reviewChat: Mock; archiveCapyChat: Mock; pinCapyChat: Mock };
const sourceWith = (fail: Partial<Record<keyof Calls, boolean>> = {}) => {
  const call = (k: keyof Calls) => vi.fn(async () => (fail[k] ? Promise.reject(new ConvexError('Convex 500')) : null));
  return { clearCaptain: call('clearCaptain'), pinCaptain: call('pinCaptain'), archiveChat: call('archiveChat'), pinChat: call('pinChat'), reviewChat: call('reviewChat'), archiveCapyChat: call('archiveCapyChat'), pinCapyChat: call('pinCapyChat') } as unknown as IntegrationsSource & Calls;
};

beforeEach(() => {
  stack = [];
  ui = {
    pushUndoStep: (revert) => {
      stack.push(revert);
      return () => {
        const i = stack.indexOf(revert);
        if (i >= 0) stack.splice(i, 1);
      };
    },
    invalidateToastUndo: vi.fn<() => void>(),
    archived: vi.fn<(name: string) => void>(),
    failed: vi.fn<(text: string) => void>(),
  };
});

describe('archiving from Agents says so in a toast with Undo, and ⌘Z brings it back', () => {
  it('archives a Captain as one undo step said in a toast, and undo brings it back pinned as it was', async () => {
    const source = sourceWith();
    const halcyon = cap('halcyon', { pinnedAt: 5 });
    await archiveCaptainUndoable(source, halcyon, ui);
    expect(source.clearCaptain.mock.calls).toEqual([[halcyon, true]]);
    expect(ui.archived).toHaveBeenCalledWith('Halcyon');
    expect(stack).toHaveLength(1);
    expect(await undo()).toBe(true);
    expect(source.clearCaptain.mock.calls[1]).toEqual([halcyon, false]);
    expect(source.pinCaptain.mock.calls).toEqual([['halcyon', true]]);
    expect(ui.failed).not.toHaveBeenCalled();
  });

  it('archives a chat, and undo brings it back pinned and unread if it was', async () => {
    const source = sourceWith();
    const c = chat({ pinnedAt: 3, turns: [turn(true), turn(false)] });
    await archiveChatUndoable(source, c, ui);
    expect(source.archiveChat.mock.calls).toEqual([[c.ref]]);
    expect(ui.archived).toHaveBeenCalledWith('App-icon set');
    expect(await undo()).toBe(true);
    expect(source.archiveChat.mock.calls[1]).toEqual([c.ref, false]);
    expect(source.pinChat.mock.calls).toEqual([[c.ref, true]]);
    expect(source.reviewChat.mock.calls).toEqual([[c.ref, false]]);
  });

  it('archives a Capy chat in yoji, and undo brings it back pinned if it was', async () => {
    const source = sourceWith();
    const c = { id: 'jam_1', title: 'Launch reel', status: 'idle', needsYou: false, unread: false, lastActivityAt: 1, createdAt: 1, pinnedAt: 4 };
    await archiveCapyChatUndoable(source, c, ui);
    expect(source.archiveCapyChat.mock.calls).toEqual([['jam_1', true]]);
    expect(ui.archived).toHaveBeenCalledWith('Launch reel');
    expect(await undo()).toBe(true);
    expect(source.archiveCapyChat.mock.calls[1]).toEqual(['jam_1', false]);
    expect(source.pinCapyChat.mock.calls).toEqual([['jam_1', true]]);
  });

  it('leaves the pin and read state alone on undo when the chat had neither', async () => {
    const source = sourceWith();
    await archiveChatUndoable(source, chat(), ui);
    await undo();
    expect(source.pinChat).not.toHaveBeenCalled();
    expect(source.reviewChat).not.toHaveBeenCalled();
  });

  it('drops the undo step and the toast’s Undo when the archive is refused, and says why', async () => {
    const source = sourceWith({ clearCaptain: true });
    await archiveCaptainUndoable(source, cap('bramble'), ui);
    expect(stack).toEqual([]);
    expect(ui.invalidateToastUndo).toHaveBeenCalledOnce();
    expect(ui.failed.mock.calls[0]![0]).toMatch(/^Couldn’t archive Bramble: /);
  });

  it('says so when undo is refused, and leaves the row archived', async () => {
    const source = sourceWith();
    await archiveChatUndoable(source, chat(), ui);
    source.archiveChat.mockImplementationOnce(async () => Promise.reject(new ConvexError('Convex 500')));
    expect(await undo()).toBe(false);
    expect(ui.failed.mock.calls[0]![0]).toMatch(/^Couldn’t bring back App-icon set: /);
  });
});

describe('E never cascades through the list', () => {
  /** The audit's repro: Halcyon shown and E pressed every gap ms; each E archives the shown row and moves to its neighbour, as Agents.tsx does. */
  function pressE(times: number, gap: number): string[] {
    let now = 0;
    const guard = createArchiveGuard(ARCHIVE_GUARD_MS, () => now);
    let order = ['capy:halcyon', 'capy:bramble', 'capy:juniper', `${CANVAS}:a`, `${CANVAS}:b`];
    let shown: string | null = order[0]!;
    const archived: string[] = [];
    for (let i = 0; i < times; i++, now += gap) {
      if (!shown || guard.blocks(shown)) continue;
      const next = neighbourOf(order, shown);
      archived.push(shown);
      order = order.filter((k) => k !== shown);
      shown = next;
      guard.hold(next);
    }
    return archived;
  }

  it('archives one Captain for three presses 220 ms apart (it archived three before)', () => {
    expect(pressE(3, 220)).toEqual(['capy:halcyon']);
  });

  it('archives one for five presses 40 ms apart (it archived five before)', () => {
    expect(pressE(5, 40)).toEqual(['capy:halcyon']);
  });

  it('still archives the neighbour once you’ve had time to see it', () => {
    expect(pressE(3, ARCHIVE_GUARD_MS + 50)).toEqual(['capy:halcyon', 'capy:bramble', 'capy:juniper']);
  });

  it('holds only the row the archive moved you to, so moving on and pressing E archives at once', () => {
    let now = 0;
    const guard = createArchiveGuard(ARCHIVE_GUARD_MS, () => now);
    guard.hold('capy:bramble');
    now = 100;
    expect(guard.blocks('capy:bramble')).toBe(true);
    expect(guard.blocks('capy:juniper')).toBe(false);
    now = ARCHIVE_GUARD_MS;
    expect(guard.blocks('capy:bramble')).toBe(false);
  });

  it('moves to the row after, else the one before, else nothing', () => {
    expect(neighbourOf(['a', 'b', 'c'], 'b')).toBe('c');
    expect(neighbourOf(['a', 'b', 'c'], 'c')).toBe('b');
    expect(neighbourOf(['a'], 'a')).toBeNull();
  });
});
