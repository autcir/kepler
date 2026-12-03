// Stands in for convex/react's ConvexReactClient: every query, mutation and action is answered from the fixed
// sample data in fixtures.ts, so the real renderer components draw with no network at all.
import { getFunctionName, type FunctionReference } from 'convex/server';
import { canvasItems, captains, captainViews, events, files, flight, inboxItems, integrations, peaks, slackChannels, snapshot, threads } from './fixtures';
import { attention } from '../src/shared/attention';
import { TASK_PAGE, taskPages } from '../src/shared/types';

type Args = Record<string, unknown>;

function answer(name: string, args: Args): unknown {
  const id = typeof args.id === 'string' ? args.id : '';
  const fileId = typeof args.fileId === 'string' ? args.fileId : '';
  const signed = (f: string) => ({ url: files[f]?.url ?? '', expiresAt: '2099-01-01T00:00:00Z' });
  switch (name) {
    case 'data:snapshot':
      return snapshot;
    case 'data:numbers':
      return { nextNum: snapshot.nextNum, pages: taskPages(Math.max(0, ...snapshot.tasks.map((t) => t.num))) };
    case 'data:tasks':
      return snapshot.tasks.filter((t) => Math.floor(t.num / TASK_PAGE) === args.page);
    case 'data:sessions':
      return snapshot.sessions;
    case 'data:tags':
      return snapshot.tags;
    case 'data:projects':
      return snapshot.projects ?? [];
    case 'integrations:list':
      return integrations;
    case 'events:range':
      return events;
    case 'inbox:list':
      return inboxItems;
    case 'inbox:unreadCount':
      return inboxItems.filter((i) => !i.read).length;
    case 'agents:list':
      return canvasItems;
    case 'capy:captains':
    case 'capy:list':
    case 'agents:captains':
      return captains;
    case 'capy:flight':
    case 'agents:flight':
      return flight;
    case 'capy:view':
      return captainViews[id];
    case 'capy:earlier':
      return { messages: [], before: null };
    case 'capy:fileUrl':
      return signed(fileId);
    case 'inbox:canvasMedia':
      return { ...signed(fileId), expiresAt: Date.now() + 3_600_000, ...(files[fileId]?.poster ? { posterUrl: files[fileId]!.poster } : {}) };
    case 'inbox:canvasPeaks':
      return peaks;
    case 'inbox:thread':
      return threads[id] ?? [];
    case 'inbox:people':
    case 'inbox:owners':
      return [];
    case 'inbox:emoji':
      return {};
    case 'inbox:slackChannels':
      return slackChannels;
    case 'attention:counts':
      return { ...attention(inboxItems, canvasItems, captains), handled: [] };
    case 'prefs:get':
      return {};
    case 'documents:list':
    case 'documents:folders':
    case 'agent:chats':
    case 'capyChats:list':
    case 'agent:messages':
      return [];
    default:
      return null;
  }
}

const nameOf = (ref: unknown) => getFunctionName(ref as FunctionReference<'query'>);

export class ConvexReactClient {
  constructor(_url?: string, _options?: unknown) {}
  watchQuery(ref: unknown, args: Args = {}) {
    const value = answer(nameOf(ref), args);
    return { localQueryResult: () => value, onUpdate: (_cb: () => void) => () => undefined, journal: () => undefined };
  }
  query(ref: unknown, args: Args = {}): Promise<unknown> {
    return Promise.resolve(answer(nameOf(ref), args));
  }
  mutation(ref: unknown, args: Args = {}): Promise<unknown> {
    return Promise.resolve(answer(nameOf(ref), args));
  }
  action(ref: unknown, args: Args = {}): Promise<unknown> {
    return Promise.resolve(answer(nameOf(ref), args));
  }
  prewarmQuery(): void {}
  setAuth(): void {}
  clearAuth(): void {}
  connectionState() {
    return { isWebSocketConnected: true, hasInflightRequests: false };
  }
  subscribeToConnectionState(_cb: () => void) {
    return () => undefined;
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
}
