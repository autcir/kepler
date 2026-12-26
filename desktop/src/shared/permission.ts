/** How much Kepler does alone in one conversation. The server decides; the page only shows and asks. */
export type PermissionLevel = 'watch' | 'ask' | 'act' | 'free';

export interface Permission {
  level: PermissionLevel;
  /** When `free` ends, by the clock of the server. */
  freeUntil: string | null;
  /** The level a new conversation starts from. */
  starting: PermissionLevel;
  /** What this person may choose here. */
  choices: PermissionLevel[];
  /** The computer of the server cannot close a chat in, so none works alone there. */
  noFence: boolean;
}

export const PERMISSION_LEVELS: Array<{ code: PermissionLevel; name: string; detail: string }> = [
  { code: 'watch', name: 'Watches', detail: 'Reads and reports. Changes nothing.' },
  { code: 'ask', name: 'Asks', detail: 'Stops before every change.' },
  { code: 'act', name: 'Works alone', detail: 'Works, and asks only for what is serious.' },
  { code: 'free', name: 'No brakes', detail: 'Stops only at the fixed limits, for 8 hours.' },
];

export const FIXED_LIMITS = 'Releases, spending, passwords, deletions and files outside the project always wait for you.';

export const permissionName = (code: PermissionLevel): string => PERMISSION_LEVELS.find((level) => level.code === code)!.name;

/** What people write after the command, in both languages of the app. */
const WORDS: Record<string, PermissionLevel> = {
  watch: 'watch', watches: 'watch', guarda: 'watch',
  ask: 'ask', asks: 'ask', chiede: 'ask', chiedi: 'ask',
  act: 'act', 'works alone': 'act', 'fa da solo': 'act',
  free: 'free', 'no brakes': 'free', 'senza freni': 'free',
};

/** `/permissions` or `/permessi`, alone or with a level. `null` is any other message. */
export function permissionCommand(text: string): { level: PermissionLevel | null; unknown: string } | null {
  const found = /^\/(?:permissions|permessi)(?:\s+([\s\S]*))?$/i.exec(text.trim());
  if (!found) return null;
  const word = (found[1] ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const level = WORDS[word] ?? null;
  return { level, unknown: level ? '' : word };
}

/** The time left, rounded up: `7 h 59 min`. `null` when it is over. */
export function timeLeft(until: string | null, now: number): string | null {
  const minutes = until ? Math.ceil((Date.parse(until) - now) / 60_000) : 0;
  if (!(minutes > 0)) return null;
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}
