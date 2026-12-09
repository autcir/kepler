import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chat } from '../../shared/agents';
import type { Captain } from '../../shared/captains';
import { CONFIRM_ARM_MS } from '../../shared/archiveConfirm';
import { SLIDE_CSS } from '../../shared/motion';
import { CANVAS, CANVAS_NAME } from '../../shared/canvasAgent';

vi.hoisted(() => {
  const saved = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as Storage;
});
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useSyncExternalStore: (subscribe: () => () => void, get: () => unknown) => react.useSyncExternalStore(subscribe, get, get) };
});

const { archiveCaptainAsking, archiveChatAsking, captainKeys, captainMenu } = await import('./Agents');
const { archiveConfirm } = await import('./ArchiveConfirm');

const captain: Captain = { id: 'cap1', name: 'Halcyon', color: '#AE69B1', avatar: { emoji: '🎬' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 2, unread: false, lastActivityAt: 0 };
const chat = { key: `${CANVAS}:c1`, ref: { chatId: 'c1' }, title: 'App-icon set', turns: [], pinnedAt: undefined } as unknown as Chat;
const css = readFileSync(new URL('./Agents.css', import.meta.url), 'utf8');

const deps = () => {
  const source = { clearCaptain: vi.fn(async () => undefined), pinCaptain: vi.fn(async () => undefined), archiveChat: vi.fn(async () => undefined), pinChat: vi.fn(async () => undefined), reviewChat: vi.fn(async () => undefined) };
  return { source, leave: vi.fn(), fail: vi.fn(), d: { source: source as never, leave: vi.fn(), fail: vi.fn() } };
};
const keysFor = (d: Parameters<typeof archiveCaptainAsking>[1]) => captainKeys(captain, { pin: vi.fn(), clear: (c) => archiveCaptainAsking(c, d), answer: vi.fn(), open: vi.fn(), copy: vi.fn() });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
});
afterEach(() => {
  archiveConfirm.cancel();
  vi.useRealTimers();
});

describe('Agents asks before an archive on the Mac', () => {
  it('one E alone never archives a Captain or moves the selection', () => {
    const { d } = deps();
    keysFor(d).e!();
    vi.advanceTimersByTime(5_000);
    expect(d.source.clearCaptain).not.toHaveBeenCalled();
    expect(d.leave).not.toHaveBeenCalled();
    expect(archiveConfirm.get()).toMatchObject({ key: 'capy:cap1', name: 'Halcyon' });
  });

  it('E, E does nothing more; E then Return archives exactly once and only then moves the selection', () => {
    const { d } = deps();
    const keys = keysFor(d);
    keys.e!();
    expect(archiveConfirm.key({ key: 'e' })).toBe('hold');
    vi.advanceTimersByTime(CONFIRM_ARM_MS);
    archiveConfirm.key({ key: 'Enter' });
    archiveConfirm.key({ key: 'Enter' });
    expect(d.source.clearCaptain).toHaveBeenCalledTimes(1);
    expect(d.source.clearCaptain).toHaveBeenCalledWith(captain, true);
    expect(d.leave).toHaveBeenCalledTimes(1);
    expect(d.leave).toHaveBeenCalledWith('capy:cap1');
  });

  it('Esc cancels with the selection unchanged and nothing archived', () => {
    const { d } = deps();
    archiveChatAsking(chat, false, d);
    vi.advanceTimersByTime(CONFIRM_ARM_MS);
    archiveConfirm.key({ key: 'Escape' });
    archiveConfirm.key({ key: 'Enter' });
    expect(archiveConfirm.get()).toBeNull();
    expect(d.source.archiveChat).not.toHaveBeenCalled();
    expect(d.leave).not.toHaveBeenCalled();
  });

  it('the right-click menu\'s Archive asks too, and a click on Archive archives once', () => {
    const { d } = deps();
    captainMenu(captain, { pin: vi.fn(), clear: (c) => archiveCaptainAsking(c, d), answer: vi.fn() }).flat().find((a) => a.label === 'Archive')!.run();
    expect(d.source.clearCaptain).not.toHaveBeenCalled();
    expect(archiveConfirm.confirm()).toBe(false);
    vi.advanceTimersByTime(CONFIRM_ARM_MS);
    expect(archiveConfirm.confirm()).toBe(true);
    expect(archiveConfirm.confirm()).toBe(false);
    expect(d.source.clearCaptain).toHaveBeenCalledTimes(1);
  });

  it(`an ${CANVAS_NAME} chat's confirm archives it once in yoji, through the Undo step`, () => {
    const { d } = deps();
    archiveChatAsking(chat, false, d);
    vi.advanceTimersByTime(CONFIRM_ARM_MS);
    archiveConfirm.key({ key: 'Enter' });
    expect(d.source.archiveChat).toHaveBeenCalledTimes(1);
    expect(d.source.archiveChat).toHaveBeenCalledWith(chat.ref);
  });

  it('bringing a chat or a Captain back from Archived doesn\'t ask', () => {
    const { d } = deps();
    archiveChatAsking(chat, true, d);
    archiveCaptainAsking({ ...captain, cleared: true }, d);
    expect(archiveConfirm.get()).toBeNull();
    expect(d.source.archiveChat).toHaveBeenCalledWith(chat.ref, false);
  });

  it('is the popover surface on the 12 px radius with the pink default, moving on the 250 ms slide and only fading under Reduce Motion', () => {
    const arc = css.match(/\.arc\{[^}]*\}/)![0];
    expect(arc).toContain('background:var(--popover)');
    expect(arc).toContain('border-radius:12px');
    expect(arc).toContain('animation:arc-in var(--dur-slow) var(--ease-standard) both');
    expect(css).toContain('.arc.out{pointer-events:none;animation:arc-out var(--dur-slow) var(--ease-standard) both}');
    expect(css).toContain('.arc .btn.pri:focus-visible{box-shadow:var(--focus-ring-gap)}');
    expect(SLIDE_CSS).toBe('cubic-bezier(0.35,0.67,0.04,0.98)');
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{\s*\.arc,\.arc\.up\{animation-name:arc-fade-in\}\s*\.arc\.out,\.arc\.up\.out\{animation-name:arc-fade-out\}/);
  });
});
