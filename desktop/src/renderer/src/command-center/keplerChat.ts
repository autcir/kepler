/** The chat with Kepler that stands over every project. The server knows it by what it does not have: a project. */

interface Conversation {
  id: string;
  projectId?: string | null;
  status?: string;
  updatedAt?: string;
}

/** The last conversation held over every project, to go on from. `null` when there is none yet. */
export function keplerConversation<T extends Conversation>(sessions: readonly T[]): T | null {
  const over = sessions.filter((session) => !session.projectId && session.status !== 'archived');
  return over.reduce<T | null>((last, session) => (last && (last.updatedAt ?? '') >= (session.updatedAt ?? '') ? last : session), null);
}

/** The project a message goes to. Over every project it goes to none: Kepler splits the work itself, and a project
 * guessed for the owner is how a request landed in the first one of the list. */
export function messageProject(overAll: boolean, ...candidates: Array<string | null | undefined>): string | undefined {
  return overAll ? undefined : candidates.find((id): id is string => Boolean(id));
}
