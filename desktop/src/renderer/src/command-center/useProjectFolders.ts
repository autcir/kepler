import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ProjectFolder } from '../../../shared/projectFolders';
import { api } from './apiClient';

export interface ProjectFolderActions {
  create: (name: string, parentId?: string, projectId?: string) => Promise<void>;
  rename: (id: string, name: string) => Promise<void>;
  /** Up or down among the folders beside it. */
  move: (id: string, position: number) => Promise<void>;
  remove: (id: string) => Promise<void>;
  place: (projectIds: string[], folderId: string | null) => Promise<void>;
}

/** The folders of the list of projects. Every answer of the server is the whole list, so nothing is guessed here. */
export function useProjectFolders(
  onToast: (text: string) => void,
  reloadOn: unknown,
): { folders: ProjectFolder[]; actions: ProjectFolderActions } {
  const [folders, setFolders] = useState<ProjectFolder[]>([]);

  const change = useCallback(
    async (ask: () => Promise<{ folders: ProjectFolder[] }>): Promise<ProjectFolder[] | null> => {
      try {
        const { folders: next } = await ask();
        setFolders(next);
        return next;
      } catch (error) {
        onToast(error instanceof Error ? error.message : 'The folder was not changed');
        return null;
      }
    },
    [onToast],
  );

  useEffect(() => {
    let here = true;
    // Without an answer the list stays as it was: projects are never hidden by a folder that did not load.
    api.getProjectFolders().then((answer) => here && setFolders(answer.folders), () => undefined);
    return () => { here = false; };
  }, [reloadOn]);

  const actions = useMemo<ProjectFolderActions>(() => ({
    create: async (name, parentId, projectId) => {
      const before = new Set(folders.map((folder) => folder.id));
      const next = await change(() => api.createProjectFolder(name, parentId));
      const made = next?.find((folder) => !before.has(folder.id) && (folder.parentId ?? undefined) === parentId);
      if (made && projectId) await change(() => api.placeProjects([projectId], made.id));
    },
    rename: async (id, name) => void (await change(() => api.updateProjectFolder(id, { name }))),
    move: async (id, position) => void (await change(() => api.updateProjectFolder(id, { position }))),
    remove: async (id) => void (await change(() => api.deleteProjectFolder(id))),
    place: async (projectIds, folderId) => void (await change(() => api.placeProjects(projectIds, folderId))),
  }), [change, folders]);

  return { folders, actions };
}
