import type { OptimisticLocalStore } from 'convex/browser';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { describe, expect, it } from 'vitest';
import { api } from '../../convex/_generated/api';
import { optimisticOps, optimisticTag, readSnapshot, restoreLocal, watchSnapshot, type Watch } from './sync';
import { TASK_PAGE, taskPages } from './types';

const task = (id: string, o: Record<string, unknown> = {}) => ({
  _id: id,
  _creationTime: 10,
  num: 1,
  title: id,
  notes: '',
  status: 'todo',
  priority: 0,
  tags: [],
  length: 60,
  link: '',
  checklist: [],
  createdAt: 0,
  updatedAt: 0,
  ...o,
});
const session = (id: string, o: Record<string, unknown> = {}) => ({ _id: id, _creationTime: 10, day: '2026-10-09', start: 600, end: 660, title: '', ...o });
const snapshot = () => ({
  tasks: [task('a', { sessionId: 's' }), task('b', { sessionId: 'n' }), task('c', { sessionId: 'n' }), ...Array.from({ length: 20 }, (_, i) => task(`t${i}`))],
  sessions: [session('s'), session('n'), session('u', { title: 'Brand session' })],
  tags: [{ _id: 'g1', _creationTime: 1, name: 'docs', color: 'oklch(70% .14 158)', order: 0 }],
  projects: [{ _id: 'p1', _creationTime: 1, name: 'Orbit', color: '#e5484d', order: 0, createdAt: 0 }],
  nextNum: 24,
});
type Snap = ReturnType<typeof snapshot>;

const key = (query: unknown, args: unknown) => `${getFunctionName(query as FunctionReference<'query'>)}:${JSON.stringify(args)}`;

/** A local store holding the snapshot's split queries, as a client watching them has it; `s.value` reads it back whole. */
const store = (snap: Snap) => {
  const results = new Map<string, unknown>([
    [key(api.data.numbers, {}), { nextNum: snap.nextNum, pages: taskPages(Math.max(...snap.tasks.map((t) => t.num))) }],
    [key(api.data.sessions, {}), snap.sessions],
    [key(api.data.tags, {}), snap.tags],
    [key(api.data.projects, {}), snap.projects],
  ]);
  for (const t of snap.tasks) {
    const k = key(api.data.tasks, { page: Math.floor(t.num / TASK_PAGE) });
    results.set(k, [...((results.get(k) as unknown[]) ?? []), t]);
  }
  const writes: string[] = [];
  const local = {
    getQuery: (query: unknown, args: unknown) => results.get(key(query, args)),
    setQuery: (query: unknown, args: unknown, value: unknown) => {
      writes.push(key(query, args));
      results.set(key(query, args), value);
    },
  } as unknown as OptimisticLocalStore;
  const s = { get value() { return readSnapshot((query, args) => local.getQuery(query, args)) as unknown as Snap; } };
  return { s, local, results, writes };
};

describe('optimisticOps', () => {
  it('writes back the original object for every task and session an op left alone', () => {
    const snap = snapshot(), { s, local } = store(snap);
    optimisticOps([{ kind: 'updateTask', id: 'b', patch: { title: 'Ship the launch post' } }])(local);
    const changed = s.value.tasks.filter((t, i) => t !== snap.tasks[i]);
    expect(changed.map((t) => t._id)).toEqual(['b']);
    expect(changed[0]).toMatchObject({ title: 'Ship the launch post', _creationTime: 10 });
    s.value.sessions.forEach((x, i) => expect(x).toBe(snap.sessions[i]));
    expect(s.value.tags).toBe(snap.tags);
    expect(s.value.projects).toBe(snap.projects);
    expect(snap.tasks[1].title).toBe('b');
  });

  it('only gives new identities to what a session move touched, and stamps new documents', () => {
    const snap = snapshot(), { s, local } = store(snap);
    optimisticOps(
      [
        { kind: 'moveSession', id: 's', day: '2026-10-10', start: 600, end: 690 },
        { kind: 'createTask', task: { title: 'Call Ada Example', status: 'todo', priority: 0, tags: [], length: 30, notes: '', link: '' }, day: '2026-10-11', time: 540 },
      ],
    )(local);
    expect(s.value.tasks.filter((t, i) => t !== snap.tasks[i]).map((t) => t._id)).toEqual(['a', 'new_task_1']);
    expect(s.value.sessions.filter((x, i) => x !== snap.sessions[i]).map((x) => x._id)).toEqual(['s', 'new_session_2']);
    expect(s.value.tasks[0]).toMatchObject({ length: 90 });
    expect(snap.tasks[0].length).toBe(60);
    expect(s.value.tasks.at(-1)!._creationTime).toEqual(expect.any(Number));
    expect(s.value.sessions.at(-1)!._creationTime).toEqual(expect.any(Number));
    expect(s.value.nextNum).toBe(25);
  });
});

describe('restoreLocal', () => {
  it('keeps every document the undo entries do not name', () => {
    const snap = snapshot(), { s, local } = store(snap);
    const { _id, _creationTime, ...before } = task('b', { title: 'Old title' });
    void _id;
    void _creationTime;
    restoreLocal(local, [{ table: 'tasks', id: 'b', before } as never]);
    const changed = s.value.tasks.filter((t, i) => t !== snap.tasks[i]);
    expect(changed.map((t) => t._id)).toEqual(['b']);
    expect(changed[0]).toMatchObject({ title: 'Old title', _creationTime: 10 });
    s.value.sessions.forEach((x, i) => expect(x).toBe(snap.sessions[i]));
  });
});

describe('the split snapshot', () => {
  const paged = () => {
    const snap = snapshot();
    snap.tasks = snap.tasks.map((t, i) => ({ ...t, num: 1 + i * 20, _creationTime: 10 + i }));
    snap.nextNum = snap.tasks.length * 20;
    return snap;
  };

  it('writes back only the task page an edit touched, and leaves sessions, tags and projects alone', () => {
    const snap = paged(), { s, local, writes } = store(snap);
    optimisticOps([{ kind: 'updateTask', id: 't10', patch: { title: 'Ship the launch post' } }])(local);
    expect(writes).toEqual([key(api.data.tasks, { page: Math.floor(snap.tasks.find((t) => t._id === 't10')!.num / TASK_PAGE) })]);
    expect(s.value.tasks.map((t) => t._id)).toEqual(snap.tasks.map((t) => t._id));
    expect(s.value.tasks.find((t) => t._id === 't10')!.title).toBe('Ship the launch post');
  });

  it('puts a new task in the page after the newest, and counts the next number', () => {
    const snap = paged(), { s, local, writes } = store(snap);
    optimisticOps([{ kind: 'createTask', task: { title: 'Call Ada Example', status: 'todo', priority: 0, tags: [], length: 30, notes: '', link: '' } }])(local);
    expect(writes).toEqual([key(api.data.tasks, { page: Math.floor(snap.nextNum / TASK_PAGE) }), key(api.data.numbers, {})]);
    expect(s.value.tasks.at(-1)).toMatchObject({ title: 'Call Ada Example', num: snap.nextNum });
    expect(s.value.nextNum).toBe(snap.nextNum + 1);
  });

  it('renames a tag on every page that uses it', () => {
    const snap = paged();
    snap.tasks = snap.tasks.map((t, i) => (i % 10 === 0 ? { ...t, tags: ['docs'] as never[] } : t));
    const { s, local, writes } = store(snap);
    optimisticTag({ kind: 'update', id: 'g1', name: 'Writing' })(local);
    expect(writes.filter((w) => w.startsWith('data:tasks')).length).toBe(new Set(snap.tasks.filter((t) => t.tags.length).map((t) => Math.floor(t.num / TASK_PAGE))).size);
    expect(s.value.tags[0].name).toBe('writing');
    expect(s.value.tasks.filter((t) => (t.tags as string[]).includes('writing')).length).toBe(3);
  });

  it('is not ready while a page before the last is loading, and counts a last page that has not loaded as empty', () => {
    const snap = paged(), { local, results } = store(snap);
    const pages = taskPages(Math.max(...snap.tasks.map((t) => t.num)));
    results.delete(key(api.data.tasks, { page: pages - 1 }));
    expect(readSnapshot((q, a) => local.getQuery(q, a))?.tasks).toHaveLength(snap.tasks.length);
    results.delete(key(api.data.tasks, { page: 0 }));
    expect(readSnapshot((q, a) => local.getQuery(q, a))).toBeUndefined();
  });

  it('watches a page per hundred task numbers, follows the count, and calls back once per change', () => {
    const snap = paged(), { results } = store(snap);
    const listeners = new Map<string, Set<() => void>>();
    const watchQuery = ((query: unknown, args: unknown): Watch<unknown> => {
      const k = key(query, args);
      return {
        localQueryResult: () => results.get(k),
        onUpdate: (cb) => {
          listeners.set(k, (listeners.get(k) ?? new Set()).add(cb));
          return () => listeners.get(k)!.delete(cb);
        },
      };
    }) as never;
    const numbers = results.get(key(api.data.numbers, {}));
    results.delete(key(api.data.numbers, {}));
    const seen: number[] = [];
    const stop = watchSnapshot(watchQuery, (got) => seen.push(got.tasks.length), (e) => { throw e; });
    const watched = () => [...listeners].filter(([k, l]) => k.startsWith('data:tasks') && l.size).map(([k]) => JSON.parse(k.slice('data:tasks:'.length)).page as number);
    const fire = () => { for (const l of listeners.values()) for (const cb of [...l]) cb(); };
    expect(seen).toEqual([]);
    expect(watched()).toEqual(Array.from({ length: 8 }, (_, i) => i));
    results.set(key(api.data.numbers, {}), numbers);
    fire();
    expect(watched()).toEqual(Array.from({ length: taskPages(Math.max(...snap.tasks.map((t) => t.num))) }, (_, i) => i));
    expect(seen).toEqual([snap.tasks.length]);
    fire();
    expect(seen).toEqual([snap.tasks.length]);
    results.set(key(api.data.sessions, {}), [...snap.sessions]);
    fire();
    expect(seen).toEqual([snap.tasks.length, snap.tasks.length]);
    stop();
    expect([...listeners.values()].every((l) => !l.size)).toBe(true);
  });
});
