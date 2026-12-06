import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * G-SESSIONI (6/12 15:05 and 17:00): panes closed in the panel stayed alive in the service, finished sessions were never
 * closed, and Herdr said "working" for thirty sessions that only waited in a queue. Live sessions are counted at the
 * source (the panes Herdr really has), not from Kepler's own list, and a session that has touched no file for
 * 20 minutes becomes a warning.
 */

export const SESSION_IDLE_MS = 20 * 60 * 1000;

export interface StoredSession {
  id: string;
  paneId: string;
  state: string;
  workingDirectory: string;
  /** ISO time the session was created, the floor for "no file touched since". */
  createdAt: string;
}

export interface NativePane {
  paneId: string;
}

export type CensusIssueKind =
  /** A native pane Kepler has no session for: nobody sees it, it keeps consuming. */
  | 'invisible'
  /** Kepler thinks the session runs, but the pane no longer exists. */
  | 'ghost'
  /** The session is finished or stopped in Kepler, but its pane is still alive. */
  | 'finished_still_open'
  /** A live session that touched no file for 20 minutes. */
  | 'idle';

export interface CensusIssue {
  kind: CensusIssueKind;
  paneId: string;
  sessionId?: string;
  /** One sentence for the owner. */
  message: string;
}

export interface Census {
  /** Panes alive at the source. This is the number to show and to cap, never the stored list. */
  liveAtSource: number;
  /** What Kepler's own list says is running, for comparison. */
  liveInStore: number;
  issues: CensusIssue[];
}

const LIVE_STATES = new Set(['running', 'awaiting_input', 'idle']);
const ENDED_STATES = new Set(['completed', 'stopped', 'failed']);

/**
 * Compares the panes alive at the source with the stored sessions.
 * `lastTouchMs` gives the time of the newest file change of a worktree (undefined when it cannot be read: then
 * no idle warning is raised for that session, because "unknown" is not "idle").
 */
export function takeCensus(input: {
  stored: StoredSession[];
  native: NativePane[];
  nowMs: number;
  lastTouchMs: (workingDirectory: string) => number | undefined;
  idleMs?: number;
}): Census {
  const idleMs = input.idleMs ?? SESSION_IDLE_MS;
  const nativeIds = new Set(input.native.map((pane) => pane.paneId));
  const storedByPane = new Map(input.stored.map((session) => [session.paneId, session]));
  const issues: CensusIssue[] = [];

  for (const pane of input.native) {
    if (!storedByPane.has(pane.paneId)) {
      issues.push({ kind: 'invisible', paneId: pane.paneId, message: `Pane ${pane.paneId} is alive but Kepler has no session for it.` });
    }
  }
  for (const session of input.stored) {
    const alive = nativeIds.has(session.paneId);
    if (LIVE_STATES.has(session.state) && !alive) {
      issues.push({ kind: 'ghost', paneId: session.paneId, sessionId: session.id, message: `Session ${session.id} is listed as ${session.state} but pane ${session.paneId} no longer exists.` });
    } else if (ENDED_STATES.has(session.state) && alive) {
      issues.push({ kind: 'finished_still_open', paneId: session.paneId, sessionId: session.id, message: `Session ${session.id} is ${session.state} but pane ${session.paneId} is still alive: close it.` });
    } else if (LIVE_STATES.has(session.state) && alive) {
      const touched = input.lastTouchMs(session.workingDirectory);
      if (touched === undefined) continue;
      const since = Math.max(touched, Date.parse(session.createdAt) || 0);
      if (input.nowMs - since >= idleMs) {
        const minutes = Math.round((input.nowMs - since) / 60000);
        issues.push({ kind: 'idle', paneId: session.paneId, sessionId: session.id, message: `Session ${session.id} has touched no file for ${minutes} minutes (limit ${Math.round(idleMs / 60000)}).` });
      }
    }
  }
  return {
    liveAtSource: input.native.length,
    liveInStore: input.stored.filter((session) => LIVE_STATES.has(session.state)).length,
    issues,
  };
}

/** Time of the newest changed or untracked file of a git worktree, or undefined when git cannot say. */
export function newestFileTouchMs(workingDirectory: string): number | undefined {
  try {
    const out = execFileSync('git', ['-C', workingDirectory, 'ls-files', '--modified', '--others', '--exclude-standard', '-z'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
      maxBuffer: 4 * 1024 * 1024,
    });
    let newest = 0;
    for (const name of out.split('\0').filter(Boolean).slice(0, 2000)) {
      try {
        newest = Math.max(newest, statSync(join(workingDirectory, name)).mtimeMs);
      } catch {
        // A file deleted since the listing does not count.
      }
    }
    if (newest > 0) return newest;
    // Nothing changed in the working tree: the last commit is the last touch.
    const head = execFileSync('git', ['-C', workingDirectory, 'log', '-1', '--format=%ct'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim();
    return head ? Number(head) * 1000 : undefined;
  } catch {
    return undefined;
  }
}
