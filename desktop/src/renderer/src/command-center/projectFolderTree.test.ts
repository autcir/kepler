import { describe, expect, it } from 'vitest';
import type { ProjectFolder } from '../../../shared/projectFolders';
import { folderChoices, folderTree, projectsIn } from './projectFolderTree';

const folder = (id: string, projectIds: string[], parentId: string | null = null): ProjectFolder => ({ id, name: id.toUpperCase(), parentId, position: 0, projectIds });
const folders = [folder('games', ['a']), folder('space', ['b', 'gone'], 'games'), folder('sites', [])];
const groups = ['a', 'b', 'c'].map((projectId) => ({ projectId }));

describe('folders of projects', () => {
  it('puts each project once, in its folder or in none', () => {
    const tree = folderTree(folders, groups);
    expect(tree.folders.map((node) => node.folder.id)).toEqual(['games', 'sites']);
    expect(tree.folders[0]!.folders[0]!.groups).toEqual([{ projectId: 'b' }]);
    expect(projectsIn(tree.folders[0]!)).toHaveLength(2);
    expect(tree.loose).toEqual([{ projectId: 'c' }]);
  });

  it('shows a folder whose parent is missing instead of losing what is in it', () => {
    expect(folderTree([folder('space', ['b'], 'gone')], groups).folders[0]!.groups).toEqual([{ projectId: 'b' }]);
  });

  it('names a folder with the one it is in', () => {
    expect(folderChoices(folders).map((choice) => choice.label)).toEqual(['GAMES', 'GAMES / SPACE', 'SITES']);
  });
});
