/** A folder of the list of projects: at the top, or inside one that is. */
export interface ProjectFolder {
  id: string;
  name: string;
  parentId: string | null;
  position: number;
  projectIds: string[];
}
