import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chat } from '../../shared/agents';
import type { Captain } from '../../shared/captains';
import { flightGroups, type CrewIssue, type FlightHide, type FlightIssue, type FlightRow, type FlightThread } from '../../shared/inFlight';
import { hideFlightUndoable, useFlightHides, type IntegrationsSource, type MoveUndoUi } from '../../shared/integrations';
import { CANVAS, CANVAS_NAME } from '../../shared/canvasAgent';

vi.mock('./integrationsData', () => ({ useCaptains: () => ({ captains: [] }), useFlight: () => ({ threads: [], error: null }), useFlightLeaving: <T,>(groups: T) => groups, useIntegrationsSource: () => null, useConnected: () => true, useFlightHides: () => new Map(), hideFlightUndoable: () => Promise.resolve() }));
vi.mock('./agentsUi', () => ({ AgentAvatar: () => null, agentFor: () => ({}), useKnownChats: () => [], useNow: () => 0 }));
vi.mock('./Captains', () => ({ CaptainFace: () => null }));
const { FlightTip, IssueCard, flightKey, rowMenu } = await import('./InFlight');

const NOW = Date.parse('2026-11-16T21:00:00Z'), MIN = 60_000;
const captain: Captain = { id: 'cap1', name: 'Halcyon', color: '#5AAB6B', avatar: { emoji: '⚙️' }, status: 'working', needsYou: false, crewNeedsYou: 0, crewCount: 4, unread: false, lastActivityAt: NOW };

const mine: FlightIssue[] = [
  { id: 'i_need', code: 'ORB-101', title: 'Borderline scout rejections', state: 'Needs you', at: NOW - 5 * MIN },
  { id: 'i_wait', code: 'ORB-102', title: 'Press kit sign-off', state: 'Waiting', at: NOW - 9 * MIN },
  { id: 'i_prog', code: 'ORB-103', title: 'Launch page polish', state: 'In progress', at: NOW - 14 * MIN },
];
const crew: CrewIssue[] = [
  { id: 'c_prog', code: 'ORB-201', title: 'Orbit hero recut', state: 'In progress', at: NOW - 30 * MIN, captainId: 'cap1', threads: [] },
  { id: 'c_rev', code: 'ORB-202', title: 'Speaker toggle for audio', state: 'In review', at: NOW - 40 * MIN, captainId: 'cap1', threads: [], prOpen: true },
  { id: 'c_wait', code: 'ORB-203', title: 'Font licence answer', state: 'Waiting', at: NOW - 50 * MIN, captainId: 'cap1', threads: ['t_a'] },
  { id: 'c_need', code: 'ORB-204', title: 'Pick the poster crop', state: 'Needs you', at: NOW - 60 * MIN, captainId: 'cap1', threads: ['t_b'] },
];
const threads: FlightThread[] = [
  { id: 't_a', captainId: 'cap1', title: 'Font licence', status: 'working', at: NOW - MIN },
  { id: 't_b', captainId: 'cap1', title: 'Poster crops', status: 'waiting', at: NOW - 2 * MIN },
  { id: 't_work', captainId: 'cap1', title: 'Trailer captions', status: 'working', at: NOW - MIN },
  { id: 't_queue', captainId: 'cap1', title: 'Moodboard pass', status: 'waiting', at: NOW - 3 * MIN },
];
const chats = [{ key: `${CANVAS}:ch1`, title: 'Ink the 12 shapes', state: 'working', at: NOW - 4 * MIN, archived: false, line: 'Working…', latest: { kind: 'working', createdAt: NOW - 4 * MIN }, turns: [{ comments: [] }] }] as unknown as Chat[];
type Capy = { mine: FlightIssue[]; crew: CrewIssue[]; threads: FlightThread[] };

/** Capy a refresh later with nothing new on any issue: every working crew thread has moved its activity on, as it does on every step. */
const quiet = (): Capy => ({ mine, crew, threads: threads.map((t) => (t.status === 'working' ? { ...t, at: t.at + 45_000 } : t)) });

/** Capy a refresh later with new activity on one issue: `change` applied to it (a newer updatedAt, another state). */
const touched = (id: string, change: Partial<FlightIssue>): Capy => ({ ...quiet(), mine: mine.map((i) => (i.id === id ? { ...i, ...change } : i)), crew: crew.map((i) => (i.id === id ? { ...i, ...change } : i)) });

const read = <T,>(hook: () => T): T => {
  let out!: T;
  renderToStaticMarkup(createElement(() => ((out = hook()), null)));
  return out;
};

/** The rows In flight draws on the Mac and the phone, with this app's unconfirmed hides on top of what's stored. */
const panel = (capy: Capy, stored: FlightHide[] = []): FlightRow[] => flightGroups([captain], capy.threads, chats, NOW, capy.mine, 'Mara Quinn', capy.crew, read(() => useFlightHides(stored))).flatMap((g) => g.rows);
const listed = (rows: FlightRow[], key: string) => rows.find((r) => r.key === key && r.status !== 'done');

let stack: (() => Promise<boolean>)[];
let ui: MoveUndoUi & { moved: ReturnType<typeof vi.fn>; failed: ReturnType<typeof vi.fn> };
const hideFlight = vi.fn(async (_h: FlightHide) => null);
const setIssueState = vi.fn(async () => null);
const source = { setIssueState, hideFlight, showFlight: vi.fn(async () => null) } as unknown as IntegrationsSource;

beforeEach(() => {
  vi.useFakeTimers();
  stack = [];
  ui = { pushUndoStep: (revert) => (stack.push(revert), () => void stack.splice(stack.indexOf(revert), 1)), invalidateToastUndo: vi.fn(), moved: vi.fn(), failed: vi.fn() };
  hideFlight.mockClear();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  expect(setIssueState).not.toHaveBeenCalled();
});

const press = (key: string) => ({ key, metaKey: false, ctrlKey: false, altKey: false, isComposing: false, target: null });
const card = (row: FlightRow) => {
  const tip = { group: { key: 'cap1', name: 'Halcyon', captain, rows: [] }, row, top: 100, right: 300 };
  return renderToStaticMarkup(row.issue ? createElement(IssueCard, { tip, onEnter: () => undefined, onLeave: () => undefined, onClear: () => undefined }) : createElement(FlightTip, { tip, onClear: () => undefined }));
};
const ROWS = [
  ['your Needs you task', 'i_need'],
  ['your Waiting task', 'i_wait'],
  ['your In progress task', 'i_prog'],
  ['a crew’s In progress issue', 'c_prog'],
  ['a crew’s In review issue', 'c_rev'],
  ['a crew’s Waiting issue', 'c_wait'],
  ['a crew’s Needs you issue', 'c_need'],
  ['a working crew thread', 't_work'],
  ['a queued crew thread', 't_queue'],
  [`an ${CANVAS_NAME} chat`, `${CANVAS}:ch1`],
] as const;

describe('Clear (C) is the only action on every In flight row, issues included', () => {
  it.each(ROWS)('%s offers Clear on C and its card, a menu of only Copy title and Copy link, and no status anywhere', (_, id) => {
    const row = listed(panel({ mine, crew, threads }), id)!;
    expect(row).toBeDefined();
    expect([flightKey(press('c'), row, false), flightKey(press('C'), row, false), flightKey(press('d'), row, false), flightKey(press('D'), row, false)]).toEqual(['clear', 'clear', 'swallow', 'swallow']);
    const html = card(row);
    expect(html).toContain('<button type="button" class="flight-card-keys"><kbd>C</kbd> Clear</button>');
    expect(html).not.toContain('<kbd>D</kbd>');
    expect(rowMenu(row).map((s) => s.map((a) => [a.label, a.keys, a.checked]))).toEqual([[['Copy title', [], undefined], ['Copy link', [], undefined]]]);
  });

  it.each(ROWS)('%s clears from its card’s Clear button', (_, id) => {
    const row = listed(panel({ mine, crew, threads }), id)!;
    const onClear = vi.fn();
    const tip = { group: { key: 'cap1', name: 'Halcyon', captain, rows: [] }, row, top: 100, right: 300 };
    let drawn: ReactElement | null = null;
    renderToStaticMarkup(createElement(() => (drawn = row.issue ? IssueCard({ tip, onEnter: () => undefined, onLeave: () => undefined, onClear }) : FlightTip({ tip, onClear }))));
    const buttons: ReactElement<{ className?: string; onClick?: () => void }>[] = [];
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node || typeof node !== 'object' || !('props' in node)) return;
      const el = node as ReactElement<{ className?: string; children?: unknown }>;
      if (el.type === 'button') buttons.push(el);
      walk(el.props.children);
    };
    walk(drawn);
    const clear = buttons.filter((b) => b.props.className === 'flight-card-keys');
    expect(clear).toHaveLength(1);
    clear[0]!.props.onClick!();
    expect(onClear).toHaveBeenCalledOnce();
  });

  it.each(ROWS)('%s clears with an undo toast, stays hidden through a refresh with nothing new, and Undo brings it back', async (_, id) => {
    const row = listed(panel({ mine, crew, threads }), id)!;
    const clearing = hideFlightUndoable(source, row, ui);
    expect(listed(panel({ mine, crew, threads }), id)).toBeUndefined();
    await clearing;
    expect(ui.moved).toHaveBeenCalledWith(`“${row.title}” cleared`);
    expect(stack).toHaveLength(1);
    const stored = hideFlight.mock.calls.map(([h]) => h);
    expect(stored).toEqual([{ row: id, at: row.since, status: row.issue?.state ?? row.status }]);
    expect(listed(panel(quiet(), stored), id)).toBeUndefined();
    expect(await stack.pop()!()).toBe(true);
    expect(listed(panel(quiet(), []), id)).toBeDefined();
    expect(ui.failed).not.toHaveBeenCalled();
  });
});

describe('a cleared issue comes back on new activity: a newer updatedAt or another state in Capy', () => {
  const ISSUES = ROWS.filter(([, id]) => !id.startsWith('t_') && !id.startsWith(CANVAS));
  const cleared = async (id: string) => {
    await hideFlightUndoable(source, listed(panel({ mine, crew, threads }), id)!, ui);
    return hideFlight.mock.calls.map(([h]) => h);
  };

  it.each(ISSUES)('%s comes back once Capy updates it', async (_, id) => {
    const stored = await cleared(id);
    const was = [...mine, ...crew].find((i) => i.id === id)!;
    expect(listed(panel(touched(id, { at: was.at + 1 }), stored), id)).toBeDefined();
  });

  it.each(ISSUES)('%s comes back once its state changes, even at the same updatedAt', async (_, id) => {
    const stored = await cleared(id);
    const was = [...mine, ...crew].find((i) => i.id === id)!, other = was.state === 'In progress' ? ('captainId' in was ? { state: 'In review', prOpen: true } : { state: 'Waiting' }) : { state: 'In progress' };
    expect(listed(panel(touched(id, other), stored), id)).toBeDefined();
  });

  it('keeps a cleared crew issue’s working thread covered, so clearing the issue doesn’t surface the thread as its own row', async () => {
    const stored = await cleared('c_wait');
    expect(panel(quiet(), stored).map((r) => r.key)).not.toContain('t_a');
  });
});

describe('no In flight path can change an issue’s status', () => {
  const root = fileURLToPath(new URL('../../..', import.meta.url));
  const files = ['src/renderer/src/InFlight.tsx', 'src/shared/inFlight.ts', 'src/shared/integrations.ts'];

  it.each(files)('%s never calls setIssueState or offers a state to move to', (file) => {
    const text = readFileSync(join(root, file), 'utf8');
    expect(text).not.toMatch(/setIssueState|moveIssue|issueMenu|STATUS_SYMBOL|meta\??\.states/);
  });
});
