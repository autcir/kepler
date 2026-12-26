// The projects of the sidebar, gathered in the folders of the owner.
import type { ProjectFolder } from '../../../shared/projectFolders';

export interface FolderNode<G> {
  folder: ProjectFolder;
  folders: FolderNode<G>[];
  groups: G[];
}

export interface FolderTree<G> {
  folders: FolderNode<G>[];
  /** The projects in no folder. */
  loose: G[];
}

export function folderTree<G extends { projectId?: string | null }>(folders: ProjectFolder[], groups: G[]): FolderTree<G> {
  const known = new Set(folders.map((folder) => folder.id));
  const homeOf = new Map(folders.flatMap((folder) => folder.projectIds.map((id) => [id, folder.id] as const)));
  const node = (folder: ProjectFolder): FolderNode<G> => ({
    folder,
    folders: folders.filter((item) => item.parentId === folder.id).map(node),
    groups: groups.filter((group) => group.projectId && homeOf.get(group.projectId) === folder.id),
  });
  return {
    folders: folders.filter((folder) => !folder.parentId || !known.has(folder.parentId)).map(node),
    loose: groups.filter((group) => !group.projectId || !homeOf.has(group.projectId)),
  };
}

export const projectsIn = <G>(node: FolderNode<G>): G[] => [...node.groups, ...node.folders.flatMap(projectsIn)];

/** The folders in the order they are read, each with the name of the one it is in. */
export function folderChoices(folders: ProjectFolder[]): Array<{ id: string; label: string }> {
  return folderTree(folders, []).folders.flatMap(({ folder, folders: inside }) => [
    { id: folder.id, label: folder.name },
    ...inside.map((child) => ({ id: child.folder.id, label: `${folder.name} / ${child.folder.name}` })),
  ]);
}
