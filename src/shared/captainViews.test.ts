import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CaptainView } from './captains';

vi.mock('convex/react', () => ({ ConvexReactClient: class {} }));

const { cachedCaptainView, keepCaptainViews, prefetchCaptain } = await import('./integrations');
type IntegrationsSource = import('./integrations').IntegrationsSource;

const view = (id: string, ...ids: string[]): CaptainView => ({
  captain: { id, name: id, color: '#000', avatar: { emoji: '⭐' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0 },
  needs: [],
  crew: [],
  waitingOn: [],
  messages: ids.map((m) => ({ id: m, mine: false, text: m, at: 0 })),
  before: null,
});

const sourceOf = (read: (id: string) => Promise<CaptainView>) => {
  const captain = vi.fn(read);
  return { source: { captain } as unknown as IntegrationsSource, captain };
};

afterEach(() => keepCaptainViews(null));

describe('Captain view cache', () => {
  it('shares one read between a press-in prefetch and the chat it opens, then keeps the view', async () => {
    let done!: (v: CaptainView) => void;
    const { source, captain } = sourceOf(() => new Promise((r) => (done = r)));
    expect(cachedCaptainView('k1')).toBeNull();
    prefetchCaptain(source, 'k1');
    prefetchCaptain(source, 'k1');
    expect(captain).toHaveBeenCalledTimes(1);
    done(view('k1', '01A'));
    await vi.waitFor(() => expect(cachedCaptainView('k1')?.messages[0]?.id).toBe('01A'));
  });

  it('skips a prefetch for a Captain read in the last 15 seconds', async () => {
    const { source, captain } = sourceOf(async (id) => view(id, '01A'));
    prefetchCaptain(source, 'k2');
    await vi.waitFor(() => expect(cachedCaptainView('k2')).not.toBeNull());
    prefetchCaptain(source, 'k2');
    expect(captain).toHaveBeenCalledTimes(1);
  });

  it('writes each new view to the store once and reads a stored one back on a fresh launch', async () => {
    const disk = new Map<string, string>();
    const write = vi.fn((id: string, json: string) => void disk.set(id, json));
    keepCaptainViews({ read: (id) => disk.get(id) ?? null, write });
    const { source } = sourceOf(async (id) => view(id, '01A', '01B'));
    prefetchCaptain(source, 'k3');
    await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
    expect(JSON.parse(disk.get('k3')!).messages.map((m: { id: string }) => m.id)).toEqual(['01A', '01B']);
    disk.set('k4', JSON.stringify(view('k4', '01Z')));
    expect(cachedCaptainView('k4')?.messages[0]?.id).toBe('01Z');
  });

  it('ignores a store entry that is not a view', () => {
    keepCaptainViews({ read: (id) => (id === 'bad1' ? '{not json' : '{"messages":3}'), write: () => undefined });
    expect(cachedCaptainView('bad1')).toBeNull();
    expect(cachedCaptainView('bad2')).toBeNull();
  });

  it('keeps the newer view when an older read comes back last', async () => {
    let n = 0;
    const { source } = sourceOf(async (id) => (n++ ? view(id, '01A') : view(id, '01A', '01C')));
    prefetchCaptain(source, 'k5');
    await vi.waitFor(() => expect(cachedCaptainView('k5')?.messages).toHaveLength(2));
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    prefetchCaptain(source, 'k5');
    await vi.waitFor(() => expect(n).toBe(2));
    await Promise.resolve();
    expect(cachedCaptainView('k5')?.messages.map((m) => m.id)).toEqual(['01A', '01C']);
    vi.restoreAllMocks();
  });
});
