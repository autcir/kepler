import { describe, expect, it } from 'vitest';
import { chatPlaces, followArrived, followMoved, followRejoin, followScrolled, followSized, jumpLabel, nearBottom, placeOf, placeTop, startFollow, tapCounts, TAP_GUARD_MS, type PlaceRow } from './chatScroll';

describe('chat scroll', () => {
  it('counts within 80px of the bottom as at the bottom', () => {
    expect(nearBottom(2000, 1200, 800)).toBe(true);
    expect(nearBottom(2000, 1120, 800)).toBe(true);
    expect(nearBottom(2000, 1119, 800)).toBe(false);
  });

  it('follows new rows while you are at the bottom', () => {
    const f = startFollow(['a', 'b']);
    expect(followArrived(f, ['a', 'b', 'c'])).toMatchObject({ toEnd: true, follow: { pinned: true, unseen: 0 } });
  });

  it('keeps your place when you have scrolled up and a new row arrives, and counts it', () => {
    let f = followScrolled(startFollow(['a', 'b']), nearBottom(3000, 400, 800));
    const r = followArrived(f, ['a', 'b', 'agent-1']);
    expect(r.toEnd).toBe(false);
    f = r.follow;
    expect(f).toMatchObject({ pinned: false, unseen: 1 });
    const again = followArrived(f, ['b', 'agent-1', 'c', 'agent-2']);
    expect(again).toMatchObject({ toEnd: false, follow: { pinned: false, unseen: 3 } });
    expect(jumpLabel(again.follow.unseen)).toBe('3 new · Jump to latest');
  });

  it('leaves you put on a refresh that brings nothing new (a Working line flip, a reread)', () => {
    const f = followScrolled(startFollow(['a']), false);
    expect(followArrived(f, ['a'])).toEqual({ follow: f, toEnd: false });
  });

  it('opens following the newest message, so the first size it learns puts it at the end', () => {
    const f = startFollow(['a', 'b']);
    expect(f.pinned).toBe(true);
    expect(followArrived(f, ['a', 'b'])).toEqual({ follow: f, toEnd: true });
  });

  it('only unpins for a scroll you made: a keyboard, inset or programmatic move that lands short goes back to the end', () => {
    const f = startFollow(['a']);
    expect(followMoved(f, 400, false)).toEqual({ follow: f, toEnd: true });
    expect(followMoved(f, 0, false)).toEqual({ follow: f, toEnd: false });
    expect(followMoved(f, 400, true)).toMatchObject({ toEnd: false, follow: { pinned: false } });
  });

  it('puts a pinned list back even when it rests only a few points short, inside the near-bottom allowance (the composer-height miss on open)', () => {
    const f = startFollow(['a']);
    expect(followMoved(f, 47, false)).toEqual({ follow: f, toEnd: true });
    expect(followMoved(f, 0.4, false)).toEqual({ follow: f, toEnd: false });
    expect(followMoved(f, -34, false)).toEqual({ follow: f, toEnd: false });
    expect(followMoved(f, 47, true)).toEqual({ follow: f, toEnd: false });
  });

  it('never drags a reader back down when something other than them moves the list', () => {
    const up = followScrolled(startFollow(['a']), false);
    expect(followMoved(up, 600, false)).toEqual({ follow: up, toEnd: false });
    expect(followMoved(up, 10, false)).toEqual({ follow: up, toEnd: false });
  });

  it('pins a send made from mid-history even while its own scroll to the end is still under way', () => {
    let f = followArrived(followScrolled(startFollow(['a', 'b']), false), ['a', 'b', 'c']).follow;
    expect(f).toMatchObject({ pinned: false, unseen: 1 });
    f = followRejoin(f);
    const passing = followMoved(f, 900, false);
    expect(passing).toEqual({ follow: f, toEnd: true });
    expect(followArrived(passing.follow, ['a', 'b', 'c', 'mine'])).toMatchObject({ toEnd: true, follow: { pinned: true, unseen: 0 } });
  });

  it('does not count a message that arrives on screen: once the end is in view, the list follows and the count clears', () => {
    const up = followArrived(followScrolled(startFollow(['a']), false), ['a', 'b']).follow;
    expect(up).toMatchObject({ pinned: false, unseen: 1 });
    expect(followSized(up, 30)).toMatchObject({ pinned: true, unseen: 0 });
    expect(followSized(up, 300)).toBe(up);
    const pinned = startFollow(['a']);
    expect(followSized(pinned, 300)).toBe(pinned);
  });

  it('ignores a tap on a card for a moment after the list moves on its own', () => {
    expect(tapCounts(1000, 1000 - TAP_GUARD_MS + 1)).toBe(false);
    expect(tapCounts(1000, 1000 - TAP_GUARD_MS)).toBe(true);
    expect(tapCounts(1000, 0)).toBe(true);
  });

  it('follows again once you scroll back down, send, or jump', () => {
    const up = followArrived(followScrolled(startFollow(['a']), false), ['a', 'b']).follow;
    expect(followScrolled(up, true)).toMatchObject({ pinned: true, unseen: 0 });
    expect(followRejoin(up)).toMatchObject({ pinned: true, unseen: 0 });
    expect(jumpLabel(0)).toBe('Jump to latest');
  });
});

/** A chat of `n` messages each `h` points tall, stacked from `from` with no gap. */
const chat = (n: number, h = 100, from = 0): PlaceRow[] => Array.from({ length: n }, (_, i) => ({ key: `m${i}`, top: from + i * h, bottom: from + (i + 1) * h }));

describe('where you left a chat', () => {
  it('a chat you have never opened starts at its end', () => {
    const places = chatPlaces();
    const rows = chat(40);
    expect(places.get('never')).toEqual({ end: true });
    expect(placeTop(places.get('never'), rows, 4000, 600)).toBe(3400);
  });

  it('left at the bottom, it reopens at the bottom however much it grew meanwhile', () => {
    const places = chatPlaces();
    places.set('a', placeOf(chat(40), 3400, true));
    expect(places.get('a')).toEqual({ end: true });
    expect(placeTop(places.get('a'), chat(45), 4500, 600)).toBe(3900);
  });

  it('left scrolled up, it reopens on the same message at the same offset, not at a raw scroll offset', () => {
    const places = chatPlaces();
    const top = 1234;
    places.set('a', placeOf(chat(40), top, false));
    expect(places.get('a')).toEqual({ end: false, key: 'm12', offset: -34 });
    expect(placeTop(places.get('a'), chat(40), 4000, 600)).toBe(top);
    expect(placeTop(places.get('a'), chat(40, 100, 300), 4300, 600)).toBe(top + 300);
    expect(placeTop(places.get('a'), chat(46), 4600, 600)).toBe(top);
  });

  it('keeps each chat apart', () => {
    const places = chatPlaces();
    places.set('a', placeOf(chat(40), 800, false));
    places.set('b', placeOf(chat(40), 3400, true));
    expect(places.get('a')).toMatchObject({ end: false, key: 'm8', offset: 0 });
    expect(places.get('b')).toEqual({ end: true });
  });

  it('a message that is gone puts the chat at its end; a place past the end or the top is clamped', () => {
    const rows = chat(10);
    expect(placeTop({ end: false, key: 'gone', offset: 0 }, rows, 1000, 600)).toBe(400);
    expect(placeTop({ end: false, key: 'm9', offset: 0 }, rows, 1000, 600)).toBe(400);
    expect(placeTop({ end: false, key: 'm0', offset: 50 }, rows, 1000, 600)).toBe(0);
    expect(placeTop({ end: true }, rows, 400, 600)).toBe(0);
  });

  it('a following list holds no message; one scrolled up names the first message still showing', () => {
    expect(placeOf(chat(10), 400, true)).toEqual({ end: true });
    expect(placeOf(chat(10), 450, false)).toEqual({ end: false, key: 'm4', offset: -50 });
    expect(placeOf(chat(10), 500, false)).toEqual({ end: false, key: 'm5', offset: 0 });
    expect(placeOf([], 0, false)).toEqual({ end: true });
  });

  it('reopened where you scrolled up, a new message does not pull you down: it counts on the pill', () => {
    const place = placeOf(chat(40), 1200, false);
    const ids = chat(40).map((r) => r.key);
    const follow = { ...startFollow(ids), pinned: place.end };
    expect(followArrived(follow, [...ids, 'm40'])).toMatchObject({ toEnd: false, follow: { pinned: false, unseen: 1 } });
  });

  it('reopened at the bottom, it stays pinned as new messages arrive', () => {
    const place = placeOf(chat(40), 3400, true);
    const ids = chat(40).map((r) => r.key);
    const follow = { ...startFollow(ids), pinned: place.end };
    expect(followArrived(follow, [...ids, 'm40'])).toMatchObject({ toEnd: true, follow: { pinned: true, unseen: 0 } });
  });
});
