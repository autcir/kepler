import { describe, expect, it } from 'vitest';
import { folderCount, folderPath, folderTree, orderedDocuments } from './folders';

const f = (_id: string, name: string, parentId?: string) => ({ _id, name, createdAt: 0, ...(parentId ? { parentId } : {}) });
const folders = [f('a', 'Launches'), f('b', 'Q4', 'a'), f('c', 'Oct', 'b'), f('d', 'Notes')];

describe('document folders', () => {
  it('walks the path from the top level down to a folder', () => {
    expect(folderPath(folders, 'c').map((x) => x.name)).toEqual(['Launches', 'Q4', 'Oct']);
    expect(folderPath(folders, null)).toEqual([]);
    expect(folderPath(folders, 'gone')).toEqual([]);
  });

  it('lists the tree depth-first and leaves out a folder and everything inside it', () => {
    expect(folderTree(folders).map((x) => `${x.depth}:${x.folder.name}`)).toEqual(['0:Launches', '1:Q4', '2:Oct', '0:Notes']);
    expect(folderTree(folders, 'b').map((x) => x.folder.name)).toEqual(['Launches', 'Notes']);
  });

  it('counts what sits directly in a folder', () => {
    expect(folderCount('a', folders, [{ _id: 'x', title: 'X', revision: 0, createdAt: 0, updatedAt: 0, folderId: 'a' }])).toBe(2);
  });
});

describe('sorting the documents list', () => {
  const d = (title: string, createdAt: number, updatedAt: number) => ({ title, createdAt, updatedAt });
  const docs = [d('beta', 1, 30), d('Alpha 10', 3, 10), d('alpha 9', 2, 20)];
  const titles = (list: { title: string }[]) => list.map((x) => x.title);

  it('puts the last edited first by default, and can sort by creation or title', () => {
    expect(titles(orderedDocuments(docs, 'edited'))).toEqual(['beta', 'alpha 9', 'Alpha 10']);
    expect(titles(orderedDocuments(docs, 'created'))).toEqual(['Alpha 10', 'alpha 9', 'beta']);
    expect(titles(orderedDocuments(docs, 'title'))).toEqual(['alpha 9', 'Alpha 10', 'beta']);
  });

  it('keeps the hand-arranged order as the server sent it, without touching the input', () => {
    expect(titles(orderedDocuments(docs, 'manual'))).toEqual(['beta', 'Alpha 10', 'alpha 9']);
    orderedDocuments(docs, 'edited');
    expect(titles(docs)).toEqual(['beta', 'Alpha 10', 'alpha 9']);
  });
});
