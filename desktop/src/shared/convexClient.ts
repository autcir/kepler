// One Convex client per process: the snapshot store, documents and integrations all ride the same socket, so every
// query is subscribed once and every optimistic update lands in the one local store the screens read.
//
// Convex forgets a query's result the moment its last listener goes, so a screen you leave and come back to would wait
// a round trip on a skeleton. The client here keeps a query a screen let go of subscribed for WARM_MS (at most
// WARM_MAX of them, the least recently left go first), so it's live and on screen at once when you come back; after
// that it remembers the query's last result (at most REMEMBERED of them), which lastResult answers so a screen that
// prefers last data to a skeleton can show it while the fresh one loads.
import { ConvexReactClient } from 'convex/react';
import { getFunctionName, type FunctionArgs, type FunctionReference, type FunctionReturnType } from 'convex/server';
import { convexToJson, type Value } from 'convex/values';
import { perAccount } from './accountCaches';

/** How long a query no screen watches stays subscribed. */
export const WARM_MS = 5 * 60_000;
/** How many queries no screen watches stay subscribed at once. */
export const WARM_MAX = 24;
/** How many queries' last results are remembered once they're no longer subscribed. */
export const REMEMBERED = 64;

interface Warm { clear(): void; last: Map<string, unknown> }

const warmOf = new WeakMap<ConvexReactClient, Warm>();
const queryKey = (query: Parameters<typeof getFunctionName>[0], args: unknown) => `${getFunctionName(query)}:${JSON.stringify(convexToJson((args ?? {}) as Value))}`;

/** The last result `client` had for a query it no longer holds, while remembered; undefined otherwise. */
export function lastResult<Q extends FunctionReference<'query'>>(client: ConvexReactClient, query: Q, args: FunctionArgs<Q>): FunctionReturnType<Q> | undefined {
  return warmOf.get(client)?.last.get(queryKey(query, args)) as FunctionReturnType<Q> | undefined;
}

const held = new Map<string, { client: ConvexReactClient; users: number; warm: Warm }>();
const warmClients = perAccount({ all: new Set<Warm>(), clear() { for (const w of this.all) w.clear(); } });

/** The process's client for `url`, opened by its first holder; `release` closes it once its last holder lets go. */
export function holdClient(url: string): { client: ConvexReactClient; release: () => void } {
  let entry = held.get(url);
  if (!entry) {
    const client = new ConvexReactClient(url, { unsavedChangesWarning: false });
    held.set(url, (entry = { client, users: 0, warm: keepWarm(client) }));
    warmClients.all.add(entry.warm);
  }
  const mine = entry;
  mine.users++;
  let released = false;
  return {
    client: mine.client,
    release: () => {
      if (released) return;
      released = true;
      if (--mine.users) return;
      if (held.get(url) === mine) held.delete(url);
      mine.warm.clear();
      warmClients.all.delete(mine.warm);
      void mine.client.close();
    },
  };
}

/**
 * Wraps `client.watchQuery` so a query keeps its subscription for a while after its last screen lets go, and records
 * each query's last result for lastResult. Answers what empties both.
 */
export function keepWarm(client: ConvexReactClient, limits: { ms: number; max: number; remembered: number } = { ms: WARM_MS, max: WARM_MAX, remembered: REMEMBERED }): Warm {
  const watchQuery = client.watchQuery.bind(client);
  const watching = new Map<string, number>();
  const idle = new Map<string, { off: () => void; timer: ReturnType<typeof setTimeout> }>();
  const last = new Map<string, unknown>();
  const letGo = (k: string) => {
    const hold = idle.get(k);
    if (!hold) return;
    idle.delete(k);
    clearTimeout(hold.timer);
    hold.off();
  };
  client.watchQuery = ((query, ...rest) => {
    const watch = watchQuery(query, ...rest);
    const k = queryKey(query, rest[0]);
    return {
      ...watch,
      onUpdate: (callback) => {
        const off = watch.onUpdate(callback);
        watching.set(k, (watching.get(k) ?? 0) + 1);
        letGo(k);
        return () => {
          const left = (watching.get(k) ?? 1) - 1;
          if (left) watching.set(k, left);
          else {
            watching.delete(k);
            idle.set(k, { off: watch.onUpdate(() => undefined), timer: setTimeout(() => letGo(k), limits.ms) });
            while (idle.size > limits.max) letGo(idle.keys().next().value!);
          }
          off();
        };
      },
      localQueryResult: () => {
        const value = watch.localQueryResult();
        if (value === undefined) return value;
        last.delete(k);
        last.set(k, value);
        while (last.size > limits.remembered) last.delete(last.keys().next().value!);
        return value;
      },
    };
  }) as typeof client.watchQuery;
  const warm: Warm = {
    last,
    clear: () => {
      for (const k of [...idle.keys()]) letGo(k);
      last.clear();
    },
  };
  warmOf.set(client, warm);
  return warm;
}
