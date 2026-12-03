// The Slack channel list behind the composers' # picker (channelTags.ts), kept per backend so typing after # filters a
// list already here instead of asking Slack. It loads when a composer asks (on focus, or the first #), stays for the
// app's run, and loads again in the background when it's asked for after CHANNELS_FRESH, showing the old list
// meanwhile. A failed load keeps the old list and tries again on the next ask.
import { useEffect, useSyncExternalStore } from 'react';
import { perAccount } from './accountCaches';
import type { ChannelList } from './channelTags';
import { integrationError, type IntegrationsSource } from './integrations';

/** How long a loaded list is used as it is before the next ask loads it again: a channel joined since shows by then. */
export const CHANNELS_FRESH = 10 * 60_000;

export interface ChannelsState { list: ChannelList | null; loading: boolean; error: string | null }

const EMPTY: ChannelsState = { list: null, loading: false, error: null };
const entries = perAccount(new Map<string, { state: ChannelsState; at: number }>());
const listeners = new Set<() => void>();

const put = (scope: string, state: ChannelsState, at: number) => {
  entries.set(scope, { state, at });
  for (const l of listeners) l();
};

/** The list as it stands for this backend. */
export const channelsState = (source: Pick<IntegrationsSource, 'scope'> | null): ChannelsState => (source && entries.get(source.scope)?.state) || EMPTY;

/** Loads the list unless one is loading or a fresh one is here. */
export function loadChannels(source: Pick<IntegrationsSource, 'scope' | 'slackChannels'>, now = Date.now()): void {
  const e = entries.get(source.scope);
  if (e?.state.loading || (e?.state.list && now - e.at < CHANNELS_FRESH)) return;
  put(source.scope, { list: e?.state.list ?? null, loading: true, error: null }, e?.at ?? 0);
  source.slackChannels().then(
    (list) => put(source.scope, { list, loading: false, error: null }, now),
    (err: unknown) => put(source.scope, { list: e?.state.list ?? null, loading: false, error: integrationError(err) }, e?.at ?? 0),
  );
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The list for a composer, loaded (or refreshed when stale) each time `wanted` turns true. */
export function useSlackChannels(source: IntegrationsSource | null, wanted: boolean): ChannelsState {
  const state = useSyncExternalStore(subscribe, () => channelsState(source), () => channelsState(source));
  useEffect(() => {
    if (source && wanted) loadChannels(source);
  }, [source, wanted]);
  return state;
}

/** Forgets every list (tests). */
export function forgetChannels(): void {
  entries.clear();
  for (const l of listeners) l();
}
