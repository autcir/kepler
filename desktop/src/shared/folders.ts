// Document folders as a tree: what sits directly in a folder, the path down to it, the flat indented
// list the "Move to" pickers show, the order things sit in once arranged by hand, and the pages a sub-page sits in.
import type { DocumentSummary, FolderSummary } from './documentContent';
import type { Key } from './i18n';

/** The folders from the top level down to `folderId`, inclusive; empty at the top level or for a missing folder. */
export function folderPath(folders: FolderSummary[], folderId: string | null | undefined): FolderSummary[] {
  const byId = new Map(folders.map((f) => [f._id, f]));
  const path: FolderSummary[] = [];
  for (let at = folderId ? byId.get(folderId) : undefined; at && !path.includes(at); at = at.parentId ? byId.get(at.parentId) : undefined) path.unshift(at);
  return path;
}

/** The pages a sub-page sits in, outermost first. */
export function parentPages(documents: readonly DocumentSummary[], parentId: string | undefined): DocumentSummary[] {
  const out: DocumentSummary[] = [];
  for (let id = parentId; id && out.length < 20;) {
    const page = documents.find((d) => d._id === id);
    if (!page || out.includes(page)) break;
    out.unshift(page);
    id = page.parentId;
  }
  return out;
}

/** Every folder depth-first, each with its depth, skipping `exclude` and everything inside it (a folder can't move into itself). */
export function folderTree(folders: FolderSummary[], exclude?: string): { folder: FolderSummary; depth: number }[] {
  const out: { folder: FolderSummary; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const folder of folders) {
      if ((folder.parentId ?? null) !== parent || folder._id === exclude) continue;
      out.push({ folder, depth });
      walk(folder._id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** How many documents and folders sit directly inside a folder. */
export function folderCount(folderId: string, folders: FolderSummary[], documents: DocumentSummary[]): number {
  return folders.filter((f) => f.parentId === folderId).length + documents.filter((d) => d.folderId === folderId).length;
}

/**
 * Hand-arranged order, lowest rank first. Things from before ranks existed count as minus \`since\` (their
 * last edit or creation), so they stay newest first until arranged. Ties keep the incoming order.
 */
export function arranged<T extends { rank?: number }>(items: T[], since: (item: T) => number): T[] {
  const key = (item: T) => item.rank ?? -since(item);
  return items.map((item, at) => ({ item, at })).sort((a, b) => key(a.item) - key(b.item) || a.at - b.at).map(({ item }) => item);
}

/** How the documents list is sorted: by last edit (the default), newest created, title, or your own drag order. */
export type DocumentOrder = 'edited' | 'created' | 'title' | 'manual';
export const DOCUMENT_ORDERS: { order: DocumentOrder; label: Key }[] = [
  { order: 'edited', label: 'docs.order.edited' },
  { order: 'created', label: 'docs.order.created' },
  { order: 'title', label: 'docs.order.title' },
  { order: 'manual', label: 'docs.order.manual' },
];

export function orderedDocuments<T extends { title: string; createdAt: number; updatedAt: number }>(documents: readonly T[], order: DocumentOrder): T[] {
  const sorted = [...documents];
  if (order === 'edited') sorted.sort((a, b) => b.updatedAt - a.updatedAt);
  else if (order === 'created') sorted.sort((a, b) => b.createdAt - a.createdAt);
  else if (order === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }));
  return sorted;
}

/** Where a dragged item lands among its siblings: their ids top to bottom with it removed, then put back at \`index\`. */
export function reordered(ids: string[], id: string, index: number): string[] {
  const rest = ids.filter((x) => x !== id);
  rest.splice(Math.max(0, Math.min(rest.length, index)), 0, id);
  return rest;
}
