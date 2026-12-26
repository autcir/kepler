// Any page can ask for the screen of an agent of Kepler. The page of the agents opens on it.
export const OPEN_WORK_EVENT = 'kepler:open-work';

/** The task an agent of Kepler works on, or worked on. */
export interface OpenWork {
  taskId: string;
  title: string;
}

export function askToOpenWork(work: OpenWork): void {
  window.dispatchEvent(new CustomEvent<OpenWork>(OPEN_WORK_EVENT, { detail: work }));
}
