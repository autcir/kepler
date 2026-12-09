import { getFunctionName } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { kind: 'query' | 'mutation' | 'action'; name: string; args: Record<string, unknown> }[] = [];
const results = new Map<string, unknown>();
let lastOptimistic: ((store: unknown) => void) | undefined;
/** Plays a backend from before link windows, which refuses the argument the way Convex does. */
let refuseWindow = false;
const refusal = () => new Error('[Request ID: x] Server Error\nArgumentValidationError: Object contains extra field `window` that is not in the validator.');

vi.mock('convex/react', () => ({
  ConvexReactClient: class {
    watchQuery(ref: never, args: Record<string, unknown>) {
      const name = getFunctionName(ref);
      calls.push({ kind: 'query', name, args });
      return {
        localQueryResult: () => {
          if (refuseWindow && 'window' in args) throw refusal();
          if (name === 'inbox:unreadCount') throw new Error("[Request ID: x] Server Error\nCould not find public function for 'inbox:unreadCount'");
          return results.get(name);
        },
        onUpdate: () => () => {},
      };
    }
    async mutation(ref: never, args: Record<string, unknown>, options?: { optimisticUpdate?: (store: unknown) => void }) {
      const name = getFunctionName(ref);
      calls.push({ kind: 'mutation', name, args });
      lastOptimistic = options?.optimisticUpdate;
      return results.get(name);
    }
    async action(ref: never, args: Record<string, unknown>) {
      const name = getFunctionName(ref);
      calls.push({ kind: 'action', name, args });
      if (refuseWindow && 'window' in args) throw refusal();
      return results.get(name);
    }
    close() {}
  },
}));

const { ago, allDayForDay, connectIntegrations, eventDate, eventsForDay, eventTime, filterInbox, neighbor, relativeTime } = await import('./integrationsData');
const { currentLinkWindow } = await import('../../shared/linkWindow');
type ExternalEvent = import('./integrationsData').ExternalEvent;
type InboxItem = import('./integrationsData').InboxItem;

const at = (day: string, h: number, m = 0) => {
  const [y, mo, d] = day.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m).getTime();
};
const ev = (p: Partial<ExternalEvent>): ExternalEvent => ({ _id: 'e', title: 'Event', start: 0, end: 0, allDay: false, day: '', endDay: '', color: '#4285F4', account: 'mara@example.com', calendarName: 'Work', ...p });
const item = (id: string, p: Partial<InboxItem> = {}): InboxItem => ({ _id: id, provider: 'slack', connectionId: 'c1', externalId: id, kind: 'mention', title: id, body: '', author: 'Ada', context: '#design', url: 'https://example.com', createdAt: 0, read: false, archived: false, ...p });

describe('time labels', () => {
  const now = new Date(2026, 9, 14, 12, 0).getTime();
  it('formats relative ages compactly', () => {
    expect(relativeTime(now - 20e3, now)).toBe('now');
    expect(relativeTime(now - 5 * 60e3, now)).toBe('5m');
    expect(relativeTime(now - 3 * 3600e3, now)).toBe('3h');
    expect(relativeTime(now - 2 * 86400e3, now)).toBe('2d');
    expect(relativeTime(new Date(2026, 8, 2).getTime(), now)).toBe('Sep 2');
    expect(relativeTime(new Date(2025, 8, 2).getTime(), now)).toBe('Sep 2, 2025');
    expect(ago(now - 10e3, now)).toBe('just now');
    expect(ago(now - 5 * 60e3, now)).toBe('5m ago');
  });

  it('labels event times and dates', () => {
    expect(eventTime(ev({ start: at('2026-10-15', 10), end: at('2026-10-15', 11) }))).toBe('10 AM – 11 AM');
    expect(eventTime(ev({ start: at('2026-10-15', 10, 30), end: at('2026-10-15', 12) }))).toBe('10:30 AM – 12 PM');
    expect(eventTime(ev({ allDay: true }))).toBe('All day');
    expect(eventDate(ev({ start: at('2026-10-15', 10), end: at('2026-10-15', 11) }))).toBe('Thu, Oct 15');
    expect(eventDate(ev({ allDay: true, day: '2026-10-15', endDay: '2026-10-17' }))).toBe('Thu, Oct 15 – Sat, Oct 17');
    expect(eventDate(ev({ allDay: true, day: '2026-10-15', endDay: '2026-10-15' }))).toBe('Thu, Oct 15');
  });
});

describe('placing events', () => {
  it('turns timed events into minutes within the local day, clamped and sorted', () => {
    const events = [
      ev({ _id: 'b', start: at('2026-10-15', 14), end: at('2026-10-15', 15) }),
      ev({ _id: 'a', start: at('2026-10-15', 9), end: at('2026-10-15', 10, 30) }),
      ev({ _id: 'late', start: at('2026-10-14', 23), end: at('2026-10-15', 1) }),
      ev({ _id: 'other', start: at('2026-10-16', 9), end: at('2026-10-16', 10) }),
      ev({ _id: 'allday', allDay: true, day: '2026-10-15', endDay: '2026-10-15', start: at('2026-10-15', 0), end: at('2026-10-16', 0) }),
      ev({ _id: 'tiny', start: at('2026-10-15', 16), end: at('2026-10-15', 16) }),
    ];
    expect(eventsForDay(events, '2026-10-15').map((e) => [e.b._id, e.start, e.end])).toEqual([
      ['late', 0, 60],
      ['a', 540, 630],
      ['b', 840, 900],
      ['tiny', 960, 975],
    ]);
  });

  it('shows all-day events on every day they cover, end day included', () => {
    const trip = ev({ _id: 'trip', allDay: true, day: '2026-10-15', endDay: '2026-10-17' });
    const one = ev({ _id: 'one', allDay: true, day: '2026-10-16', endDay: '2026-10-16' });
    const ids = (d: string) => allDayForDay([trip, one], d).map((e) => e._id);
    expect(ids('2026-10-14')).toEqual([]);
    expect(ids('2026-10-15')).toEqual(['trip']);
    expect(ids('2026-10-16')).toEqual(['trip', 'one']);
    expect(ids('2026-10-17')).toEqual(['trip']);
    expect(ids('2026-10-18')).toEqual([]);
  });
});

describe('inbox helpers', () => {
  const list = [item('a'), item('b', { provider: 'asana' }), item('c')];
  it('filters by provider', () => {
    expect(filterInbox(list, 'all').map((i) => i._id)).toEqual(['a', 'b', 'c']);
    expect(filterInbox(list, 'asana').map((i) => i._id)).toEqual(['b']);
  });
  it('moves selection to the next item, else the previous one', () => {
    expect(neighbor(list, 'a')).toBe('b');
    expect(neighbor(list, 'c')).toBe('b');
    expect(neighbor([list[0]], 'a')).toBeNull();
  });
});

describe('convex source', () => {
  const opened: string[] = [];
  beforeEach(() => {
    calls.length = 0;
    results.clear();
    opened.length = 0;
    refuseWindow = false;
    vi.stubGlobal('window', { open: (url: string) => opened.push(url) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('calls the contract functions with no key', async () => {
    const source = connectIntegrations('https://example.convex.cloud');
    results.set('integrations:startConnect', { url: 'https://accounts.google.com/o/oauth2/v2/auth?state=x' });
    results.set('inbox:toTask', { taskId: 't1' });
    await source.startConnect('google');
    await source.disconnect('c1');
    await source.setCalendar('cal1', { enabled: false });
    await source.syncNow('c1');
    await source.syncNow();
    await source.setRead(['i1'], true);
    await source.archive(['i1']);
    expect(await source.toTask('i1')).toEqual({ taskId: 't1' });
    expect(calls).toEqual([
      { kind: 'mutation', name: 'integrations:startConnect', args: { provider: 'google' } },
      { kind: 'mutation', name: 'integrations:disconnect', args: { id: 'c1' } },
      { kind: 'mutation', name: 'integrations:setCalendar', args: { id: 'cal1', enabled: false } },
      { kind: 'mutation', name: 'integrations:syncNow', args: { id: 'c1' } },
      { kind: 'mutation', name: 'integrations:syncNow', args: {} },
      { kind: 'mutation', name: 'inbox:setRead', args: { ids: ['i1'], read: true } },
      { kind: 'mutation', name: 'inbox:archive', args: { ids: ['i1'], archived: true } },
      { kind: 'mutation', name: 'inbox:toTask', args: { id: 'i1' } },
    ]);
    expect(opened).toEqual(['https://accounts.google.com/o/oauth2/v2/auth?state=x']);
  });

  it('reports query values and readable errors', () => {
    const source = connectIntegrations('https://example.convex.cloud');
    results.set('events:range', [ev({ _id: 'x' })]);
    const seen: unknown[] = [];
    source.watch('events:range', { from: '2026-10-12', to: '2026-10-18' }, (value, error) => seen.push([value, error]));
    source.watch('inbox:unreadCount', {}, (value, error) => seen.push([value, error]));
    expect(calls).toEqual([
      { kind: 'query', name: 'events:range', args: { from: '2026-10-12', to: '2026-10-18' } },
      { kind: 'query', name: 'inbox:unreadCount', args: {} },
    ]);
    expect(seen).toEqual([
      [[expect.objectContaining({ _id: 'x' })], null],
      [undefined, 'Integrations aren’t deployed to this Convex backend yet.'],
    ]);
  });

  it('updates the inbox and unread count optimistically', async () => {
    const source = connectIntegrations('https://example.convex.cloud');
    const queries = new Map<string, unknown>([
      ['inbox:list', [item('a'), item('b', { read: true }), item('c')]],
      ['inbox:unreadCount', 2],
    ]);
    const store = {
      getQuery: (ref: never) => queries.get(getFunctionName(ref)),
      getAllQueries: (ref: never) => (queries.has(getFunctionName(ref)) ? [{ args: {}, value: queries.get(getFunctionName(ref)) }] : []),
      setQuery: (ref: never, _args: unknown, value: unknown) => queries.set(getFunctionName(ref), value),
    };
    await source.setRead(['a'], true);
    lastOptimistic?.(store);
    expect(queries.get('inbox:unreadCount')).toBe(1);
    await source.archive(['c']);
    lastOptimistic?.(store);
    expect((queries.get('inbox:list') as InboxItem[]).map((i) => i._id)).toEqual(['a', 'b']);
    expect(queries.get('inbox:unreadCount')).toBe(0);
  });

  it('updates every link window’s copy of the inbox and Archived, and counts unread once', async () => {
    const source = connectIntegrations('https://example.convex.cloud');
    const copies = new Map<string, InboxItem[]>([
      ['inbox:list|{"window":7}', [item('a'), item('b')]],
      ['inbox:list|{"window":8}', [item('a'), item('b')]],
      ['inbox:archived|{"window":8}', [item('z', { archived: true })]],
    ]);
    let unread = 2;
    const store = {
      getQuery: (ref: never) => (getFunctionName(ref) === 'inbox:unreadCount' ? unread : undefined),
      getAllQueries: (ref: never) => [...copies].filter(([k]) => k.startsWith(getFunctionName(ref) + '|')).map(([k, value]) => ({ args: JSON.parse(k.split('|')[1]!), value })),
      setQuery: (ref: never, args: unknown, value: unknown) => (getFunctionName(ref) === 'inbox:unreadCount' ? (unread = value as number) : copies.set(getFunctionName(ref) + '|' + JSON.stringify(args), value as InboxItem[])),
    };
    await source.archive(['a']);
    lastOptimistic?.(store);
    expect([...copies].map(([k, v]) => [k, v.map((i) => i._id)])).toEqual([
      ['inbox:list|{"window":7}', ['b']],
      ['inbox:list|{"window":8}', ['b']],
      ['inbox:archived|{"window":8}', ['a', 'z']],
    ]);
    expect(unread).toBe(1);
  });

  it('sends the link window with every read that returns file links', async () => {
    const source = connectIntegrations('https://example.convex.cloud');
    const hour = currentLinkWindow();
    await source.thread('i1');
    await source.react('i1', '1.1', 'tada', true);
    await source.editMessage('i1', '1.1', 'hi');
    await source.deleteMessage('i1', '1.1');
    await source.reply('i1', 'hi');
    expect(calls.map((c) => [c.name, c.args.window])).toEqual([
      ['inbox:thread', hour],
      ['inbox:react', hour],
      ['inbox:editMessage', hour],
      ['inbox:deleteMessage', hour],
      ['inbox:reply', hour],
    ]);
  });

  it('reads without a link window from a backend from before them, once it refuses one', async () => {
    refuseWindow = true;
    results.set('inbox:thread', [{ ts: '1.1' }]);
    results.set('inbox:list', [item('a')]);
    const source = connectIntegrations('https://example.convex.cloud');
    expect(await source.thread('i1')).toEqual([{ ts: '1.1' }]);
    await source.thread('i1');
    const seen: unknown[] = [];
    source.watch('inbox:list', { window: 5 }, (value, error) => seen.push([value, error]));
    expect(calls.map((c) => [c.name, 'window' in c.args])).toEqual([
      ['inbox:thread', true],
      ['inbox:thread', false],
      ['inbox:thread', false],
      ['inbox:list', false],
    ]);
    expect(seen).toEqual([[[expect.objectContaining({ _id: 'a' })], null]]);
    const fresh = connectIntegrations('https://example.convex.cloud');
    calls.length = 0;
    fresh.watch('inbox:list', { window: 5 }, (value, error) => seen.push([value, error]));
    expect(calls.map((c) => c.args)).toEqual([{ window: 5 }, {}]);
    expect(seen.at(-1)).toEqual([[expect.objectContaining({ _id: 'a' })], null]);
  });

  it('never opens a non-web URL', async () => {
    const source = connectIntegrations('https://example.convex.cloud');
    results.set('integrations:startConnect', { url: 'javascript:alert(1)' });
    await source.startConnect('slack');
    expect(opened).toEqual([]);
  });
});

describe('titleRepeatsBody', () => {
  it('spots Slack titles that are just the clipped message', async () => {
    const { titleRepeatsBody } = await import('../../shared/integrations');
    expect(titleRepeatsBody({ title: '@Mara keen to hear…', body: '@Mara keen to hear your thoughts' })).toBe(true);
    expect(titleRepeatsBody({ title: 'Ship the letter', body: '@Mara can you review?' })).toBe(false);
    expect(titleRepeatsBody({ title: 'Mention', body: '' })).toBe(false);
  });
});

describe('connectCapy', () => {
  it('sends just the key with no Capy server, as before the setting existed, and the server with one', async () => {
    const source = connectIntegrations('https://example.convex.cloud');
    calls.length = 0;
    await source.connectCapy('capy-saved');
    await source.connectCapy('capy-staging', { web: 'https://capy.example.com', api: 'https://api.capy.example.com/api/v1' });
    expect(calls).toEqual([
      { kind: 'action', name: 'agents:connectCapy', args: { apiKey: 'capy-saved' } },
      { kind: 'action', name: 'agents:connectCapy', args: { apiKey: 'capy-staging', server: { web: 'https://capy.example.com', api: 'https://api.capy.example.com/api/v1' } } },
    ]);
  });
});
