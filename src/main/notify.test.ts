import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InboxItem } from '../shared/integrations';
import { CANVAS, CANVAS_NAME } from '../shared/canvasAgent';

const shown: FakeNotification[] = [];
class FakeNotification {
  handlers: Record<string, (...a: unknown[]) => void> = {};
  constructor(public opts: { title: string }) {}
  static isSupported() {
    return true;
  }
  on(event: string, fn: (...a: unknown[]) => void) {
    this.handlers[event] = fn;
    return this;
  }
  show() {
    shown.push(this);
  }
  close() {}
}
vi.mock('electron', () => ({ Notification: FakeNotification }));
vi.mock('./config', () => ({ settings: () => ({ pausedUntil: 0 }) }));

const { notifyInbox, notifySignIns } = await import('./notify');

const NOW = Date.now();

const item = (id: string, extra: Partial<InboxItem> = {}): InboxItem => ({
  _id: id, provider: 'slack', connectionId: 'c', externalId: id, kind: 'mention', title: id, body: id, author: 'Ana', context: '#design', url: 'https://slack.com', createdAt: NOW, read: false, archived: false, ...extra,
});

describe('Mac: an arriving update notifies and opens nothing until clicked', () => {
  beforeEach(() => {
    shown.length = 0;
    notifyInbox(null, true, () => undefined);
  });

  it(`shows a notification for an ${CANVAS_NAME} reply without opening its chat`, () => {
    const open = vi.fn();
    notifyInbox([item('a')], true, open);
    notifyInbox([item('b', { provider: CANVAS, [CANVAS]: { canvasId: 'cv', chatId: 'ch', outputs: [] } as never }), item('a')], true, open);
    expect(shown).toHaveLength(1);
    expect(open).not.toHaveBeenCalled();
    shown[0]!.handlers.click!();
    expect(open).toHaveBeenCalledWith({ id: 'b', chat: `${CANVAS}:cv:ch` });
  });

  it('opens nothing when a notification is closed without a click', () => {
    const open = vi.fn();
    notifyInbox([], true, open);
    notifyInbox([item('c')], true, open);
    shown[0]!.handlers.close!();
    expect(open).not.toHaveBeenCalled();
  });
});

describe('a new sign-in on another device', () => {
  const notice = (id: string, ago: number, extra: { device?: string; platform?: string } = {}) => ({ id, device: 'Ada’s iPad', platform: 'ios', via: 'pairing' as const, at: NOW - ago, ...extra });

  beforeEach(() => {
    shown.length = 0;
  });

  it('notifies once per sign-in with its device, platform and time, and a click opens it', () => {
    const open = vi.fn();
    const fresh = notice('s1', 0);
    notifySignIns([fresh], open);
    notifySignIns([fresh], open);
    expect(shown).toHaveLength(1);
    expect(shown[0]!.opts).toMatchObject({ title: 'New sign-in to Kepler' });
    expect((shown[0]!.opts as { body?: string }).body).toMatch(/^Ada’s iPad \(iOS\) signed in (at|on) .*\. Not you\? Review it in Settings › Devices\.$/);
    shown[0]!.handlers.click!();
    expect(open).toHaveBeenCalledWith(fresh);
  });

  it('stays quiet for a sign-in more than ten minutes old, which only the window’s card shows', () => {
    const open = vi.fn();
    notifySignIns([notice('s2', 11 * 60e3)], open);
    expect(shown).toHaveLength(0);
    notifySignIns([notice('s3', 60e3, { device: 'Ada’s MacBook Pro', platform: 'darwin' }), notice('s2', 11 * 60e3)], open);
    expect(shown).toHaveLength(1);
    expect((shown[0]!.opts as { body?: string }).body).toMatch(/^Ada’s MacBook Pro \(macOS\) signed in/);
  });
});
