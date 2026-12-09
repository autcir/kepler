import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Captain } from '../../shared/captains';
import type { FlightGroup, FlightRow, FlightThread } from '../../shared/inFlight';

const NOW = Date.parse('2026-11-13T18:00:00Z');
const captain: Captain = { id: 'cap1', name: 'Halcyon', color: '#5AAB6B', avatar: { emoji: '⚙️' }, status: 'waiting', needsYou: false, crewNeedsYou: 0, crewCount: 2, unread: false, lastActivityAt: 0 };
const threads: FlightThread[] = [
  { id: 't1', captainId: 'cap1', title: 'In flight elapsed', status: 'working', at: NOW - 12 * 60_000 },
  { id: 't2', captainId: 'cap1', title: 'Inbox read logic', status: 'waiting', at: NOW - 3 * 3_600_000 },
];
let leave = (groups: FlightGroup[]) => groups;

vi.mock('./integrationsData', () => ({ useCaptains: () => ({ captains: [captain] }), useFlight: () => ({ threads, error: null }), useFlightLeaving: (groups: FlightGroup[]) => leave(groups), useIntegrationsSource: () => null, useConnected: () => true, useFlightHides: () => new Map(), hideFlightUndoable: () => Promise.resolve() }));
vi.mock('./agentsUi', () => ({ AgentAvatar: () => null, agentFor: () => ({}), useKnownChats: () => [], useNow: () => Date.now() }));
vi.mock('./Captains', () => ({ CaptainFace: () => null }));
const { FlightTip, InFlight, IssueCard } = await import('./InFlight');

beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterAll(() => vi.useRealTimers());

describe('In flight elapsed time in the hover card', () => {
  const group: FlightGroup = { key: 'cap1', name: 'Halcyon', captain, rows: [] };
  const tip = (row: FlightRow) => ({ group, row, top: 100, right: 320 });

  it('draws rows with only their icon and name, nothing on hover over the name', () => {
    leave = (groups) => groups;
    const html = renderToStaticMarkup(createElement(InFlight));
    expect(html).not.toContain('flight-el');
    expect(html).toContain('</svg><span class="flight-t">In flight elapsed</span></button>');
    const css = readFileSync(new URL('./InFlight.css', import.meta.url), 'utf8');
    expect(css).not.toContain('.flight-row:hover .flight-el');
    expect(css).not.toContain('mask-image');
  });

  it('ends a thread’s card footer with its time in flight as a bare number after a dot', () => {
    const html = renderToStaticMarkup(createElement(FlightTip, { tip: tip({ key: 't1', title: 'In flight elapsed', status: 'working', summary: '', since: NOW - 12 * 60_000 }) }));
    expect(html).toContain('Working</span><i aria-hidden="true">·</i><span class="flight-el">12m</span><button type="button" class="flight-card-keys"><kbd>C</kbd> Clear</button></div>');
  });

  it('puts a task’s time in flight after its state, before Clear on C', () => {
    const row: FlightRow = { key: 'is1', title: 'Version-check writes', status: 'open', summary: '', since: NOW - 3 * 3_600_000, issue: { code: 'LUM-7302', state: 'In progress' } };
    const html = renderToStaticMarkup(createElement(IssueCard, { tip: { ...tip(row), group: { key: 'issues', name: 'Mara Quinn', issues: true, rows: [] } }, onEnter: () => undefined, onLeave: () => undefined }));
    expect(html).toContain('In progress</span><i aria-hidden="true">·</i><span class="flight-el">3h</span><button type="button" class="flight-card-keys"><kbd>C</kbd> Clear</button>');
  });

  it('offers Clear, never Done, on a crew issue under its Captain too, as a button a click presses', () => {
    const row: FlightRow = { key: 'is2', title: 'Social loop', status: 'open', summary: '', since: NOW - 60 * 60_000, issue: { code: 'ORB-412', state: 'In review' } };
    const html = renderToStaticMarkup(createElement(IssueCard, { tip: tip(row), onEnter: () => undefined, onLeave: () => undefined }));
    expect(html).toContain('In review</span><i aria-hidden="true">·</i><span class="flight-el">1h</span><button type="button" class="flight-card-keys"><kbd>C</kbd> Clear</button>');
  });

  it('shows no Clear on a row that is already done', () => {
    const html = renderToStaticMarkup(createElement(FlightTip, { tip: tip({ key: 't1', title: 'Done one', status: 'done', summary: '' }) }));
    expect(html).not.toContain('flight-card-keys');
  });

  it('shows no time for a done row or one with no start', () => {
    expect(renderToStaticMarkup(createElement(FlightTip, { tip: tip({ key: 't1', title: 'Done one', status: 'done', summary: '', since: NOW - 60_000 }) }))).not.toContain('flight-el');
    expect(renderToStaticMarkup(createElement(FlightTip, { tip: tip({ key: 't2', title: 'No start', status: 'working', summary: '' }) }))).not.toContain('flight-el');
  });
});

describe('In flight done exit', () => {
  it('marks a leaving row and its group out, with no time and out of the tab order', () => {
    leave = (groups) => groups.map((g) => ({ ...g, out: true, rows: g.rows.map((r) => ({ ...r, status: 'done' as const, exit: 'out' as const })) }));
    const html = renderToStaticMarkup(createElement(InFlight));
    expect(html).toContain('<section class="flight-group out"');
    expect(html).toContain('<button type="button" class="flight-row done out" data-flip="t1" aria-hidden="true" tabindex="-1"');
    expect(html).not.toContain('flight-el');
  });

  it('marks a row that comes in (an undo) to come down the way rows leave', () => {
    leave = (groups) => groups.map((g) => ({ ...g, rows: g.rows.map((r) => ({ ...r, enter: true as const })) }));
    expect(renderToStaticMarkup(createElement(InFlight))).toContain('class="flight-row working enter" data-flip="t1"');
  });

  it('moves a done row straight up 10px and fades it on the 250 ms slide, with no rotation, out of the flow so the rows below glide up; Reduce Motion only fades', () => {
    const css = readFileSync(new URL('./InFlight.css', import.meta.url), 'utf8');
    expect(css).toContain('transition:opacity var(--dur-slow) var(--ease-standard),transform var(--dur-slow) var(--ease-standard)');
    expect(css).toContain('.flight-row.out{opacity:0;transform:translateY(-10px);margin-bottom:-35px;pointer-events:none}');
    expect(css).toContain('@keyframes flight-enter{from{opacity:0;transform:translateY(-10px)}}');
    expect(css).not.toMatch(/rotate/);
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{[^@]*\.flight-row\.out,\.flight-group\.out \.flight-gh\{transform:none;margin-bottom:0\}/);
  });
});
