import { afterEach, describe, expect, it, vi } from 'vitest';

type Watch = { args: Record<string, unknown>; value: unknown; listeners: Set<() => void> };
const watches: Watch[] = [];
let saved: unknown = null;
vi.mock('convex/react', () => ({
  ConvexReactClient: class {
    watchQuery(_ref: unknown, args: Record<string, unknown>) {
      const watch: Watch = { args, value: undefined, listeners: new Set() };
      watches.push(watch);
      return { localQueryResult: () => watch.value, onUpdate: (cb: () => void) => { watch.listeners.add(cb); return () => watch.listeners.delete(cb); } };
    }
    mutation() { return Promise.resolve(saved); }
    close() { return Promise.resolve(); }
  },
}));
const { connectDocuments } = await import('./documents');

const record = (id: string, revision = 1) => ({ _id: id, title: 'Plan', content: '{}', revision, createdAt: 1, updatedAt: 1 });
const answer = (id: string, value: unknown) => {
  for (const watch of watches.filter((w) => w.args.id === id)) { watch.value = value; for (const cb of watch.listeners) cb(); }
};

afterEach(() => { watches.length = 0; saved = null; });

describe('opening documents', () => {
  it('shows a document opened before straight away, then the server’s version', () => {
    const source = connectDocuments('https://x.invalid');
    const first = vi.fn();
    const stop = source.watch('d1', first);
    answer('d1', record('d1'));
    stop();
    const again = vi.fn();
    source.watch('d1', again);
    expect(again).toHaveBeenCalledWith(record('d1'));
    answer('d1', record('d1', 2));
    expect(again).toHaveBeenLastCalledWith(record('d1', 2));
  });

  it('shows a prefetched document straight away and lets the hold go', () => {
    vi.useFakeTimers();
    const source = connectDocuments('https://x.invalid');
    source.prefetch!('d2');
    answer('d2', record('d2'));
    const shown = vi.fn();
    source.watch('d2', shown);
    expect(shown).toHaveBeenCalledWith(record('d2'));
    const held = watches.find((w) => w.args.id === 'd2')!;
    expect(held.listeners.size).toBe(1);
    vi.advanceTimersByTime(30_000);
    expect(held.listeners.size).toBe(0);
    vi.useRealTimers();
  });

  it('forgets a document the server says is gone', () => {
    const source = connectDocuments('https://x.invalid');
    const stop = source.watch('d3', () => {});
    answer('d3', record('d3'));
    answer('d3', null);
    stop();
    const later = vi.fn();
    source.watch('d3', later);
    expect(later).not.toHaveBeenCalled();
  });

  it('reopens with this device’s last save before the server’s copy of it arrives', async () => {
    const source = connectDocuments('https://x.invalid');
    const stop = source.watch('d4', () => {});
    answer('d4', record('d4'));
    saved = { revision: 2, updatedAt: 5 };
    await source.update('d4', { title: 'Plan B', content: '{"edited":true}' }, 1);
    stop();
    const again = vi.fn();
    source.watch('d4', again);
    expect(again).toHaveBeenCalledWith({ ...record('d4', 2), title: 'Plan B', content: '{"edited":true}', updatedAt: 5 });
  });

  it('keeps a newer version from another device over a save that finishes after it', async () => {
    const source = connectDocuments('https://x.invalid');
    const stop = source.watch('d5', () => {});
    answer('d5', record('d5', 3));
    saved = { revision: 2, updatedAt: 5 };
    await source.update('d5', { title: 'Mine', content: '{"mine":true}' }, 1);
    stop();
    const again = vi.fn();
    source.watch('d5', again);
    expect(again).toHaveBeenCalledWith(record('d5', 3));
  });
});
