import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Captain } from '../../shared/captains';
import type { FlightRow, FlightThread } from '../../shared/inFlight';
import { getUI, setUI } from './store';

const captain: Captain = { id: 'cap1', name: 'SPIKE-999', color: '#5AAB6B', avatar: { emoji: '⚙️' }, status: 'waiting', needsYou: false, crewNeedsYou: 0, crewCount: 1, unread: false, lastActivityAt: 0 };
const threads: FlightThread[] = [{ id: 't1', captainId: 'cap1', title: 'SEC remix 2: bright lydian, Kawaii Drums', status: 'working', at: 1 }];

vi.mock('./integrationsData', () => ({ useCaptains: () => ({ captains: [captain] }), useFlight: () => ({ threads, error: null }), useFlightLeaving: <T,>(groups: T) => groups, useIntegrationsSource: () => null, useConnected: () => true, useFlightHides: () => new Map(), hideFlightUndoable: () => Promise.resolve() }));
vi.mock('./agentsUi', () => ({ AgentAvatar: () => null, agentFor: () => ({}), useKnownChats: () => [] }));
vi.mock('./Captains', () => ({ CaptainFace: () => null }));
const { InFlight, copyFlightLink, copyFlightTitle, flightKey, rowMenu } = await import('./InFlight');

const writeText = vi.fn<(text: string) => Promise<void>>();
beforeEach(() => {
  setUI({ toasts: [] });
  writeText.mockReset();
  vi.stubGlobal('navigator', { clipboard: { writeText } });
});
afterEach(() => vi.unstubAllGlobals());

describe('In flight rows', () => {
  it('draws each task as a button, so a click can open the latest message about it', () => {
    const html = renderToStaticMarkup(createElement(InFlight));
    expect(html).toContain('<button type="button" class="flight-row working"');
    expect(html).toContain('SEC remix 2: bright lydian, Kawaii Drums</span></button>');
  });

  it('copies the task name and says so in a success toast', async () => {
    writeText.mockResolvedValue(undefined);
    await copyFlightTitle('SEC remix 2: bright lydian, Kawaii Drums');
    expect(writeText).toHaveBeenCalledWith('SEC remix 2: bright lydian, Kawaii Drums');
    expect(getUI().toasts.map((t) => [t.msg, t.tone])).toEqual([['Copied “SEC remix 2: bright lydian, Kawaii Drums”', 'success']]);
  });

  it('shows an error toast when the clipboard refuses', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    await copyFlightTitle('SEC remix 2');
    expect(getUI().toasts.map((t) => [t.msg, t.tone])).toEqual([['Couldn’t copy the task name', 'error']]);
  });

  it('copies a thread’s Capy link and says so', async () => {
    writeText.mockResolvedValue(undefined);
    await copyFlightLink({ key: 'jam_t1', title: 'SEC remix 2', status: 'working', summary: '' });
    expect(writeText).toHaveBeenCalledWith('https://capy.ai/thread/jam_t1');
    expect(getUI().toasts.map((t) => [t.msg, t.tone])).toEqual([['Copied link to “SEC remix 2”', 'success']]);
  });

  it('copies an issue’s Capy link, or says it couldn’t', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    await copyFlightLink({ key: 'i2', title: 'Design tool setup', status: 'open', summary: '', issue: { code: 'LUM-6938', state: 'In progress' } });
    expect(writeText).toHaveBeenCalledWith('https://capy.ai/issues/LUM-6938');
    expect(getUI().toasts.map((t) => [t.msg, t.tone])).toEqual([['Couldn’t copy the link', 'error']]);
  });
});

describe('In flight keys', () => {
  const task: FlightRow = { key: 'i2', title: 'Design tool setup', status: 'open', summary: '', issue: { code: 'LUM-6938', state: 'In progress' } };
  const thread: FlightRow = { key: 't1', title: 'SEC remix 2', status: 'working', summary: '' };
  const key = (k: string, more: Partial<KeyboardEvent> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, isComposing: false, target: null, ...more });

  it('clears a hovered task, thread or chat on C, either case, and leaves S alone', () => {
    for (const row of [task, thread]) expect([flightKey(key('c'), row, false), flightKey(key('C'), row, false), flightKey(key('s'), row, false)]).toEqual(['clear', 'clear', null]);
  });

  it('does nothing on D, on a task or any other row, but keeps it from reaching yoji’s own D', () => {
    expect([flightKey(key('d'), task, false), flightKey(key('D'), task, false), flightKey(key('d'), thread, false)]).toEqual(['swallow', 'swallow', 'swallow']);
  });

  it('keeps D on a row already done from reaching yoji’s own D', () => {
    expect(flightKey(key('d'), { ...task, status: 'done' }, false)).toBe('swallow');
    expect(flightKey(key('c'), { ...thread, status: 'done' }, false)).toBe('swallow');
  });

  it('gives a row only Copy title and Copy link in its right-click menu, with no Clear and no divider', async () => {
    const menu = rowMenu(thread);
    expect(menu.map((s) => s.map((a) => [a.label, a.keys]))).toEqual([[['Copy title', []], ['Copy link', []]]]);
    writeText.mockResolvedValue(undefined);
    menu[0]![0]!.run();
    menu[0]![1]!.run();
    await Promise.resolve();
    expect(writeText.mock.calls).toEqual([['SEC remix 2'], ['https://capy.ai/thread/t1']]);
  });

  it('gives an issue the same menu, Copy title (with its code) and Copy link, with no Clear and no status', () => {
    writeText.mockResolvedValue(undefined);
    const menu = rowMenu(task);
    expect(menu.map((s) => s.map((a) => a.label))).toEqual([['Copy title', 'Copy link']]);
    menu[0]![0]!.run();
    menu[0]![1]!.run();
    expect(writeText.mock.calls).toEqual([['LUM-6938 Design tool setup'], ['https://capy.ai/issues/LUM-6938']]);
  });

  it('leaves the key alone off a row, with a modifier (⌘D, ⌃Z), under a menu, or while typing in a field', () => {
    expect(flightKey(key('d'), undefined, false)).toBeNull();
    expect(flightKey(key('d'), task, true)).toBeNull();
    for (const mod of ['metaKey', 'ctrlKey', 'altKey', 'isComposing'] as const) expect(flightKey(key('d', { [mod]: true }), task, false)).toBeNull();
    const field = { closest: (sel: string) => (sel.includes('textarea') ? {} : null) } as unknown as EventTarget;
    expect(flightKey(key('d', { target: field }), task, false)).toBeNull();
  });
});
