import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FlightThread } from '../../shared/inFlight';
import { TASKS_UNREAD } from '../../shared/inFlight';
import { flightStaleLine, type FlightStale } from '../../shared/integrations';

const threads: FlightThread[] = [{ id: 't1', captainId: 'cap1', title: 'yoji: in-flight panel', status: 'working', at: 1 }];
let flight: { threads: FlightThread[] | null; error: string | null; stale: FlightStale | null } = { threads, error: null, stale: null };

vi.mock('./integrationsData', async () => ({ flightStaleLine: (await import('../../shared/integrations')).flightStaleLine, useCaptains: () => ({ captains: [] }), useFlight: () => flight, useFlightLeaving: <T,>(groups: T) => groups, useIntegrationsSource: () => null, useConnected: () => true, useFlightHides: () => new Map(), hideFlightUndoable: () => Promise.resolve() }));
vi.mock('./agentsUi', () => ({ AgentAvatar: () => null, agentFor: () => ({}), useKnownChats: () => [] }));
vi.mock('./Captains', () => ({ CaptainFace: () => null }));
const { InFlight } = await import('./InFlight');

const now = Date.parse('2026-11-14T10:00:00Z');

describe('In flight when Capy can’t be read', () => {
  it('says so quietly under the header, with how old the rows are, once a refresh after the first load fails', () => {
    vi.setSystemTime(now);
    flight = { threads, error: 'Capy 503', stale: { error: 'Capy 503', readAt: now - 3 * 60_000 } };
    const html = renderToStaticMarkup(createElement(InFlight));
    expect(html).toContain('<div class="flight-stale" role="status" title="Capy 503"><i aria-hidden="true"></i>Couldn’t reach Capy · updated 3m ago</div>');
    vi.useRealTimers();
  });

  it('draws no line while refreshes work, and keeps the first-load error where it was', () => {
    flight = { threads, error: null, stale: null };
    expect(renderToStaticMarkup(createElement(InFlight))).not.toContain('flight-stale');
    flight = { threads: null, error: 'Capy turned the API key down; add a new one', stale: { error: 'Capy turned the API key down; add a new one', readAt: null } };
    const html = renderToStaticMarkup(createElement(InFlight));
    expect(html).not.toContain('flight-stale');
    expect(html).toContain('<div class="flight-empty">Capy turned the API key down; add a new one</div>');
  });

  it('names what you can fix, and the tasks when only they went unread', () => {
    expect(flightStaleLine({ error: 'Capy turned the API key down; add a new one', readAt: now - 30_000 }, now)).toBe('Capy turned the API key down; add a new one · updated just now');
    expect(flightStaleLine({ error: TASKS_UNREAD, readAt: now - 2 * 3600_000 }, now)).toBe('Couldn’t read your Capy tasks · updated 2h ago');
    expect(flightStaleLine({ error: 'Capy 500: InternalError', readAt: null }, now)).toBe('Couldn’t reach Capy');
  });
});
