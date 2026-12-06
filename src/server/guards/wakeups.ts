/**
 * G-SVEGLIA (5/12 06:35, 5/12 12:35, 4/12 09:40): "giro alle 03:30" was announced and nothing happened for six and a half
 * hours; a gate went green at 05:25 and was seen at 06:31; work was said to be stopped without stopping it. Every time
 * announced in a message gets its own wakeup, created by Kepler the moment the message is saved, and every delegated
 * step has someone watching it: a running step whose pane is gone is a warning, not a silence.
 */

export interface Wakeup {
  id: string;
  /** ISO time the wakeup fires. */
  at: string;
  /** What was announced, with the words of the message. */
  note: string;
  createdAt: string;
  /** Set when the wakeup fired and the owner was told. */
  firedAt?: string;
}

export interface AnnouncedTime {
  /** The words that announced it, as written. */
  raw: string;
  atMs: number;
}

const MINUTE = 60_000;
// A clock time has minutes ("03:30", "6.15") or is a bare hour followed by the end of the sentence, "h", "ore", or a
// joining word ("entro le 23 e poi..."). "alle 5 sessioni", "alle 30%" and "per le 40 giri" are amounts, not times.
const CLOCK =
  /\b(?:alle(?:\s+ore)?|entro\s+le|verso\s+le|per\s+le|dopo\s+le|at|by|around)\s+(\d{1,2})(?:[:.](\d{2})(?!\d)|(?!\d)(?=\s*(?:h\b|ore\b|[,;!?)]|\.(?!\d)|$)|\s+(?:e|poi|ti|mi|il|la|si|and|then|we|i)\b))/gi;
const RELATIVE = /\b(?:tra|fra|in|within)\s+(\d{1,3})\s*(minut[io]|min|ore|ora|hours?|minutes?|h)\b/gi;
const TOMORROW = /\bdomani\b|\btomorrow\b/i;

/**
 * Times announced in a message: a clock time ("alle 03:30", "entro le 18") or a delay ("tra 20 minuti"). A clock time that
 * has already passed today means tomorrow, as people say it. "domani" pushes a clock time one more day.
 */
export function findAnnouncedTimes(text: string, nowMs: number): AnnouncedTime[] {
  const found: AnnouncedTime[] = [];
  const now = new Date(nowMs);
  const tomorrow = TOMORROW.test(text);
  for (const match of text.matchAll(CLOCK)) {
    const hour = Number(match[1]);
    const minute = Number(match[2] ?? 0);
    if (hour > 23 || minute > 59) continue;
    const at = new Date(now);
    at.setHours(hour, minute, 0, 0);
    if (tomorrow || at.getTime() <= nowMs) at.setDate(at.getDate() + 1);
    found.push({ raw: match[0].trim(), atMs: at.getTime() });
  }
  for (const match of text.matchAll(RELATIVE)) {
    const amount = Number(match[1]);
    const hours = /^(?:ore|ora|hour|h)/i.test(match[2]);
    if (amount <= 0) continue;
    found.push({ raw: match[0].trim(), atMs: nowMs + amount * (hours ? 60 : 1) * MINUTE });
  }
  return found.sort((a, b) => a.atMs - b.atMs);
}

/** A wakeup covers an announced time when it fires within 10 minutes of it, before or after. */
const COVER_MS = 10 * MINUTE;

/** Announced times that no existing wakeup covers. */
export function unwatchedAnnouncements(text: string, wakeups: Wakeup[], nowMs: number): AnnouncedTime[] {
  return findAnnouncedTimes(text, nowMs).filter((a) => !wakeups.some((w) => Math.abs(Date.parse(w.at) - a.atMs) <= COVER_MS));
}

/**
 * The wakeups to add for a message so that every announced time has one. Pure: the caller stores them.
 * Ids come from `newId` so tests are deterministic.
 */
export function wakeupsForMessage(text: string, existing: Wakeup[], nowMs: number, newId: () => string): Wakeup[] {
  return unwatchedAnnouncements(text, existing, nowMs).map((a) => ({
    id: newId(),
    at: new Date(a.atMs).toISOString(),
    note: `Announced: "${a.raw}"`,
    createdAt: new Date(nowMs).toISOString(),
  }));
}

/** Wakeups whose time has come and that were not yet raised. */
export function dueWakeups(wakeups: Wakeup[], nowMs: number): Wakeup[] {
  return wakeups.filter((w) => !w.firedAt && Date.parse(w.at) <= nowMs);
}

/* ---- Delegated work nobody watches ---- */

export interface WatchedStep {
  id: string;
  title: string;
  status: string;
  /** Run of an external agent server, when the step went there. */
  runId?: string;
}

export interface WatchedSession {
  stepId?: string;
  state: string;
}

const LIVE = new Set(['running', 'awaiting_input', 'idle']);

/** Running steps with no live pane and no run behind them: work that was delegated and has nobody watching it. */
export function unwatchedSteps(steps: WatchedStep[], sessions: WatchedSession[]): WatchedStep[] {
  return steps.filter((step) => step.status === 'running' && !step.runId && !sessions.some((s) => s.stepId === step.id && LIVE.has(s.state)));
}
