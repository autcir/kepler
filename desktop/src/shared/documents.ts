// Documents for desktop and mobile: a subscription to the document list on the process's Convex client, a watch
// per open document, and the writes the editor's autosave makes.
import { makeFunctionReference } from 'convex/server';
import { ConvexError } from 'convex/values';
import { holdClient } from './convexClient';
import type { DocumentDraft, SavedDocument } from './documentAutosave';
import type { DocumentHead, DocumentMatch, DocumentRecord, DocumentSummary, FolderSummary } from './documentContent';

export interface DocumentSnapshot { documents: DocumentSummary[]; folders: FolderSummary[]; ready: boolean; error: string | null }
export interface DocumentsSource {
  scope: string;
  connectionId?: number;
  subscribe: (listener: () => void) => () => void;
  snapshot: () => DocumentSnapshot;
  /** Answers at once with the last version seen on this device (opened before, or prefetched), then with the server's. */
  watch: (id: string, listener: (document: DocumentRecord | null, error?: string) => void) => () => void;
  /** Starts loading a document the pointer is resting on, so opening it shows it straight away; held for a short while. */
  prefetch?: (id: string) => void;
  /** Documents whose text has every word of `query` (documents:search), each with the words around its first match. */
  search?: (query: string) => Promise<DocumentMatch[]>;
  /** The first blocks of up to 100 documents for their cards (documents:heads), with the revision each was worked out at. */
  heads?: (ids: string[]) => Promise<DocumentHead[]>;
  /** With `parentId`, a sub-page of that document, in its folder unless `folderId` names another. */
  create: (draft?: DocumentDraft, folderId?: string | null, parentId?: string) => Promise<string>;
  move: (id: string, folderId: string | null) => Promise<null>;
  /** Drag and drop: into \`parent\` with that level's documents or folders numbered in \`order\`. */
  arrange: (kind: 'document' | 'folder', id: string, parent: string | null, order: string[]) => Promise<null>;
  createFolder: (name: string, parentId?: string | null) => Promise<string>;
  renameFolder: (id: string, name: string) => Promise<null>;
  moveFolder: (id: string, parentId: string | null) => Promise<null>;
  removeFolder: (id: string) => Promise<null>;
  update: (id: string, draft: DocumentDraft, revision: number) => Promise<SavedDocument>;
  remove: (id: string, revision: number) => Promise<null>;
  keepAlive?: (work: Promise<unknown>) => void;
  close?: () => void;
}

export function documentError(error: unknown): string {
  if (error instanceof ConvexError) return String(error.data);
  if (error instanceof Error) return error.message.match(/Uncaught ConvexError: ([^\n]+)/)?.[1] ?? error.message.split('\n')[0];
  return String(error);
}

const list = makeFunctionReference<'query', Record<string, never>, DocumentSummary[]>('documents:list');
const get = makeFunctionReference<'query', { id: string }, DocumentRecord | null>('documents:get');
const folders = makeFunctionReference<'query', Record<string, never>, FolderSummary[]>('documents:folders');
const create = makeFunctionReference<'mutation', { title?: string; content?: string; folderId?: string; parentId?: string }, string>('documents:create');
const move = makeFunctionReference<'mutation', { id: string; folderId: string | null }, null>('documents:move');
const arrange = makeFunctionReference<'mutation', { kind: 'document' | 'folder'; id: string; parent: string | null; order: string[] }, null>('documents:arrange');
const createFolder = makeFunctionReference<'mutation', { name: string; parentId?: string }, string>('documents:createFolder');
const renameFolder = makeFunctionReference<'mutation', { id: string; name: string }, null>('documents:renameFolder');
const moveFolder = makeFunctionReference<'mutation', { id: string; parentId: string | null }, null>('documents:moveFolder');
const removeFolder = makeFunctionReference<'mutation', { id: string }, null>('documents:removeFolder');
const update = makeFunctionReference<'mutation', { title: string; content: string; id: string; revision: number }, SavedDocument>('documents:update');
const remove = makeFunctionReference<'mutation', { id: string; revision: number }, null>('documents:remove');
const search = makeFunctionReference<'query', { query: string }, DocumentMatch[]>('documents:search');
const heads = makeFunctionReference<'query', { ids: string[] }, DocumentHead[]>('documents:heads');
let connectionId = 0;
const KEEP_DOCUMENTS = 30, HOLD_PREFETCH = 6, PREFETCH_MS = 30_000;

export function connectDocuments(url: string): DocumentsSource {
  const { client, release: releaseClient } = holdClient(url);
  let state: DocumentSnapshot = { documents: [], folders: [], ready: false, error: null };
  const listeners = new Set<() => void>(), pending = new Set<Promise<unknown>>();
  let closed = false;
  const watch = client.watchQuery(list, {}), folderWatch = client.watchQuery(folders, {});
  const read = () => {
    try {
      const documents = watch.localQueryResult();
      if (documents !== undefined) state = { ...state, documents, ready: true, error: null };
    } catch (error) { state = { ...state, error: documentError(error) }; }
    try {
      const list = folderWatch.localQueryResult();
      if (list !== undefined) state = { ...state, folders: list };
    } catch {
      state = { ...state, folders: [] };
    }
    for (const listener of listeners) listener();
  };
  const offDocuments = watch.onUpdate(read), offFolders = folderWatch.onUpdate(read);
  const unsubscribe = () => { offDocuments(); offFolders(); };
  const seen = new Map<string, DocumentRecord>();
  const remember = (document: DocumentRecord) => {
    seen.delete(document._id);
    seen.set(document._id, document);
    if (seen.size > KEEP_DOCUMENTS) seen.delete(seen.keys().next().value!);
  };
  const held = new Map<string, { off: () => void; timer: ReturnType<typeof setTimeout> }>();
  const release = (id: string) => {
    const hold = held.get(id);
    if (!hold) return;
    clearTimeout(hold.timer);
    hold.off();
    held.delete(id);
  };
  const track = <T,>(promise: Promise<T>): Promise<T> => {
    pending.add(promise);
    void promise.then(() => pending.delete(promise), () => pending.delete(promise));
    return promise;
  };
  return {
    scope: url,
    connectionId: ++connectionId,
    snapshot: () => state,
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    watch: (id, listener) => {
      const query = client.watchQuery(get, { id });
      let answered = false;
      const read = () => {
        try {
          const document = query.localQueryResult();
          if (document === undefined) return;
          answered = true;
          if (document) remember(document);
          else seen.delete(id);
          listener(document);
        } catch (error) { answered = true; listener(null, documentError(error)); }
      };
      const off = query.onUpdate(read);
      read();
      const known = seen.get(id);
      if (!answered && known) listener(known);
      return off;
    },
    prefetch: (id) => {
      const hold = held.get(id);
      if (hold) {
        clearTimeout(hold.timer);
        hold.timer = setTimeout(() => release(id), PREFETCH_MS);
        return;
      }
      if (closed) return;
      const query = client.watchQuery(get, { id });
      const off = query.onUpdate(() => {
        try {
          const document = query.localQueryResult();
          if (document) remember(document);
        } catch {}
      });
      held.set(id, { off, timer: setTimeout(() => release(id), PREFETCH_MS) });
      if (held.size > HOLD_PREFETCH) release(held.keys().next().value!);
    },
    search: (query) => client.query(search, { query }),
    heads: (ids) => client.query(heads, { ids }),
    create: (draft, folderId, parentId) => track(client.mutation(create, { ...draft, ...(folderId ? { folderId } : {}), ...(parentId ? { parentId } : {}) })),
    move: (id, folderId) => track(client.mutation(move, { id, folderId })),
    arrange: (kind, id, parent, order) => track(client.mutation(arrange, { kind, id, parent, order })),
    createFolder: (name, parentId) => track(client.mutation(createFolder, { name, ...(parentId ? { parentId } : {}) })),
    renameFolder: (id, name) => track(client.mutation(renameFolder, { id, name })),
    moveFolder: (id, parentId) => track(client.mutation(moveFolder, { id, parentId })),
    removeFolder: (id) => track(client.mutation(removeFolder, { id })),
    update: (id, draft, revision) => track(client.mutation(update, { ...draft, id, revision }).then((saved) => {
      const known = seen.get(id);
      if (known && known.revision < saved.revision) remember({ ...known, ...draft, ...saved });
      return saved;
    })),
    remove: (id, revision) => track(client.mutation(remove, { id, revision })),
    keepAlive: (work) => { track(work); },
    close: () => {
      if (closed) return;
      closed = true;
      unsubscribe();
      for (const id of [...held.keys()]) release(id);
      queueMicrotask(() => { void Promise.allSettled([...pending]).then(releaseClient); });
    },
  };
}

