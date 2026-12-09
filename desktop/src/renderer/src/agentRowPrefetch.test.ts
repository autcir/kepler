// @vitest-environment jsdom
// A Captain's chat starts loading when the pointer rests on its row or presses it, so it's there by the click: without
// it, the first open waited CAPTAIN_SETTLE_MS and then the whole capy:view read behind a skeleton.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Captain } from '../../shared/captains';
import { AgentRow, ChatRow } from './AgentsBeta';

const captain = { id: 'cap1', name: 'Mara Quinn', color: '#7c5cff', avatar: { emoji: '🦫' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, lastActivityAt: 1, unread: false } as unknown as Captain;
let host: HTMLDivElement, root: Root, read: ReturnType<typeof vi.fn>;
const base = () => ({ tab: false, menu: false, now: 2, onPick: () => undefined, onMenu: () => undefined, read });
const row = () => host.querySelector<HTMLElement>('.agb-row')!;
const fire = (type: string) => act(() => void row().dispatchEvent(new Event(type, { bubbles: true })));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  vi.useFakeTimers();
  read = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('Agents rows: reading a chat before the click', () => {
  it('reads a Captain once the pointer rests on its row', () => {
    act(() => root.render(createElement(AgentRow, { ...base(), c: captain, on: false })));
    fire('pointerover');
    act(() => void vi.advanceTimersByTime(40));
    expect(read).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(60));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('reads nothing when the pointer only passes over the row', () => {
    act(() => root.render(createElement(AgentRow, { ...base(), c: captain, on: false })));
    fire('pointerover');
    fire('pointerout');
    act(() => void vi.advanceTimersByTime(500));
    expect(read).not.toHaveBeenCalled();
  });

  it('reads at once on a press, and not again when the rest timer would have fired', () => {
    act(() => root.render(createElement(ChatRow, { ...base(), id: 'capychat:c1', title: 'Launch notes', at: 1, unread: false, source: 'capy', on: false })));
    fire('pointerover');
    fire('mousedown');
    expect(read).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(500));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('leaves the open chat alone', () => {
    act(() => root.render(createElement(AgentRow, { ...base(), c: captain, on: true })));
    fire('pointerover');
    fire('mousedown');
    act(() => void vi.advanceTimersByTime(500));
    expect(read).not.toHaveBeenCalled();
  });
});
