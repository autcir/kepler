// The Mac once opened four Convex sockets, one per module. Every module now holds the process's one client.
import { describe, expect, it, vi } from 'vitest';

const made: { url: string; closed: number }[] = [];
vi.mock('convex/react', () => ({
  ConvexReactClient: class {
    entry: { url: string; closed: number };
    constructor(url: string) {
      this.entry = { url, closed: 0 };
      made.push(this.entry);
    }
    watchQuery() {
      return { onUpdate: () => () => undefined, localQueryResult: () => undefined };
    }
    close() {
      this.entry.closed++;
      return Promise.resolve();
    }
  },
}));

const { holdClient } = await import('./convexClient');
const { connectDocuments } = await import('./documents');
const { connectIntegrations } = await import('./integrations');

describe('one Convex client per process', () => {
  it('documents and integrations share one client, closed once after the last of them lets go', async () => {
    made.length = 0;
    const docs = connectDocuments('https://a.convex.cloud');
    const integrations = connectIntegrations('https://a.convex.cloud', () => undefined);
    const store = holdClient('https://a.convex.cloud');
    expect(made).toHaveLength(1);
    docs.close?.();
    integrations.close?.();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(made[0].closed).toBe(0);
    store.release();
    store.release();
    expect(made[0].closed).toBe(1);
  });

  it('opens a fresh client after the last holder closed, and one per deployment', () => {
    made.length = 0;
    const a = holdClient('https://a.convex.cloud');
    a.release();
    const again = holdClient('https://a.convex.cloud');
    const b = holdClient('https://b.convex.cloud');
    expect(made.map((m) => m.url)).toEqual(['https://a.convex.cloud', 'https://a.convex.cloud', 'https://b.convex.cloud']);
    expect(again.client).not.toBe(a.client);
    again.release();
    b.release();
  });
});
