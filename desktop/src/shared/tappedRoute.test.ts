import { describe, expect, it } from 'vitest';
import { tappedRoute, type NoticeResponse } from './attention';
import { CANVAS, CANVAS_NAME } from './canvasAgent';

const TAP = 'expo.modules.notifications.actions.DEFAULT';
const response = (identifier: string, data: Record<string, unknown>, actionIdentifier = TAP): NoticeResponse => ({ actionIdentifier, notification: { request: { identifier, content: { data } } } });

describe('on the phone: a notification opens its chat only when you tap it', () => {
  it(`opens the ${CANVAS_NAME} chat of a tapped notification, else its Inbox item`, () => {
    expect(tappedRoute(response('n1', { chat: `${CANVAS}:cv:ch`, id: 'i1' }), TAP, new Set())).toEqual({ chat: `${CANVAS}:cv:ch` });
    expect(tappedRoute(response('n2', { id: 'i2' }), TAP, new Set())).toEqual({ id: 'i2' });
  });

  it('opens Settings › Devices for a new sign-in on another device', () => {
    expect(tappedRoute(response('n4', { signIn: 's1' }), TAP, new Set())).toEqual({ signIn: 's1' });
  });

  it('does not open it again when iOS hands back the same response on a reconnect or remount', () => {
    const opened = new Set<string>();
    const tapped = response('n1', { chat: `${CANVAS}:cv:ch` });
    expect(tappedRoute(tapped, TAP, opened)).toEqual({ chat: `${CANVAS}:cv:ch` });
    expect(tappedRoute(tapped, TAP, opened)).toBeNull();
    expect(tappedRoute({ ...tapped }, TAP, opened)).toBeNull();
  });

  it('opens nothing for a notification that only arrived, or one that was dismissed', () => {
    expect(tappedRoute(null, TAP, new Set())).toBeNull();
    expect(tappedRoute(undefined, TAP, new Set())).toBeNull();
    expect(tappedRoute(response('n3', { chat: `${CANVAS}:cv:ch` }, 'com.apple.UNNotificationDismissActionIdentifier'), TAP, new Set())).toBeNull();
  });

  it('opens a second notification for the same chat when you tap that one too', () => {
    const opened = new Set<string>();
    expect(tappedRoute(response('n1', { chat: `${CANVAS}:cv:ch` }), TAP, opened)).toEqual({ chat: `${CANVAS}:cv:ch` });
    expect(tappedRoute(response('n2', { chat: `${CANVAS}:cv:ch` }), TAP, opened)).toEqual({ chat: `${CANVAS}:cv:ch` });
  });
});
