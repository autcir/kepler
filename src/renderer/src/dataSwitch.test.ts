import { getFunctionName, type FunctionReference } from 'convex/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Op } from '../../shared/ops';
import { TASK_PAGE, taskPages, type Snapshot } from '../../shared/types';

const loaded = new Map<string, Snapshot | undefined>();
/** What each of the snapshot's split queries answers on a deployment that has `snap`. */
const part = (snap: Snapshot | undefined, query: unknown, args: { page?: number }) => {
  if (!snap) return undefined;
  const name = getFunctionName(query as FunctionReference<'query'>);
  if (name === 'data:numbers') return { nextNum: snap.nextNum, pages: taskPages(Math.max(0, ...snap.tasks.map((t) => t.num))) };
  if (name === 'data:tasks') return snap.tasks.filter((t) => Math.floor(t.num / TASK_PAGE) === args.page);
  return { 'data:sessions': snap.sessions, 'data:tags': snap.tags, 'data:projects': snap.projects ?? [] }[name];
};
const calls: { url: string; args: Record<string, unknown> }[] = [];

vi.mock('../../shared/convexClient', () => ({
  holdClient: (url: string) => ({
    release: () => undefined,
    client: {
      setAuth: () => undefined,
      clearAuth: () => undefined,
      watchQuery: (query: unknown, args: { page?: number }) => ({ localQueryResult: () => part(loaded.get(url), query, args), onUpdate: () => () => undefined }),
      mutation: (_ref: unknown, args: Record<string, unknown>) => {
        calls.push({ url, args });
        return Promise.resolve('entries' in args ? { remap: [] } : { undo: [{ table: 'tasks', id: 't1', doc: null }] });
      },
    },
  }),
}));
vi.mock('./platform', () => ({ bridge: {} }));
vi.mock('./attachFiles', () => ({ readyFile: (_k: string, f: File) => Promise.resolve(f) }));
vi.mock('./store', () => ({ getUI: () => ({}), setUI: () => undefined, toast: () => undefined, invalidateToastUndo: () => undefined }));

const { act, connect, getModel, undo } = await import('./data');

const work: Snapshot = { tasks: [{ _id: 't1', num: 1, title: 'Halden kickoff deck', status: 'todo', priority: 0, tags: [], createdAt: 0, updatedAt: 0 } as never], sessions: [], tags: [], nextNum: 2 };

beforeEach(() => {
  loaded.clear();
  calls.length = 0;
});

describe('connecting to another deployment', () => {
  it('drops the previous deployment’s tasks before the new snapshot arrives', () => {
    loaded.set('https://work.convex.cloud', work);
    connect('https://work.convex.cloud', 'k');
    expect(getModel().tasks.map((t) => t.title)).toEqual(['Halden kickoff deck']);
    connect('https://home.convex.cloud', 'k');
    expect(getModel().tasks).toEqual([]);
  });

  it('keeps the tasks when the same deployment reconnects, as on signing in', () => {
    loaded.set('https://work.convex.cloud', work);
    connect('https://work.convex.cloud', 'k');
    loaded.delete('https://work.convex.cloud');
    connect('https://work.convex.cloud', 'k', true);
    expect(getModel().tasks).toHaveLength(1);
  });

  it('never undoes the previous deployment’s action on the new one', async () => {
    loaded.set('https://work.convex.cloud', work);
    connect('https://work.convex.cloud', 'k');
    await act({ kind: 'deleteTask', id: 't1' } as Op);
    connect('https://home.convex.cloud', 'k');
    expect(await undo()).toBe(false);
    expect(calls.filter((c) => c.url === 'https://home.convex.cloud' && 'entries' in c.args)).toEqual([]);
  });

  it('still undoes within one deployment', async () => {
    loaded.set('https://work.convex.cloud', work);
    connect('https://work.convex.cloud', 'k');
    await act({ kind: 'deleteTask', id: 't1' } as Op);
    expect(await undo()).toBe(true);
  });
});
