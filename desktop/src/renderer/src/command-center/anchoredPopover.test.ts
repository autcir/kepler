// @vitest-environment node
// The menu must sit beside its trigger, never past the viewport edge, and never below the last visible row.
import { describe, expect, it } from 'vitest';
import { placePopover } from './anchoredPopover';

const viewport = { width: 1440, height: 900 };
const size = { width: 320, height: 300 };

describe('placePopover', () => {
  it('opens below and aligned to the trigger left edge', () => {
    const placed = placePopover({ top: 560, bottom: 586, left: 200, right: 236 }, size, viewport);
    expect(placed.placement).toBe('below');
    expect(placed.top).toBe(592);
    expect(placed.left).toBe(200);
    expect(placed.maxHeight).toBe(300);
  });

  it('flips above when there is no room below', () => {
    const placed = placePopover({ top: 840, bottom: 866, left: 200, right: 236 }, size, viewport);
    expect(placed.placement).toBe('above');
    // Above means: its bottom edge sits gap pixels over the trigger top.
    expect(placed.top + placed.maxHeight).toBe(834);
  });

  it('shrinks to the room it has, never overflowing the viewport', () => {
    const placed = placePopover({ top: 100, bottom: 126, left: 40, right: 76 }, { width: 320, height: 2000 }, viewport);
    expect(placed.maxHeight).toBeLessThanOrEqual(900 - 126 - 6 - 8);
    expect(placed.top + placed.maxHeight).toBeLessThanOrEqual(900);
  });

  it('pulls the panel back inside the right edge and the left margin', () => {
    const right = placePopover({ top: 300, bottom: 326, left: 1300, right: 1336 }, size, viewport);
    expect(right.left).toBe(1440 - 320 - 8);

    const narrow = placePopover({ top: 300, bottom: 326, left: 2, right: 38 }, size, { width: 360, height: 800 });
    expect(narrow.left).toBe(8);
    expect(narrow.width).toBe(320);
  });

  it('aligns to the right edge when asked', () => {
    const placed = placePopover({ top: 300, bottom: 326, left: 500, right: 536 }, size, viewport, { align: 'end' });
    expect(placed.left).toBe(536 - 320);
  });

  it('never measures a negative height or width', () => {
    const tiny = placePopover({ top: 10, bottom: 790, left: 4, right: 40 }, size, { width: 100, height: 800 });
    expect(tiny.maxHeight).toBeGreaterThanOrEqual(0);
    expect(tiny.width).toBeGreaterThanOrEqual(0);
    expect(tiny.left).toBeGreaterThanOrEqual(0);
  });
});
