// How long a reply may work before it counts as stalled (convex/turns.ts), shared so the apps and the server agree.

/** Past Convex's ten-minute action limit, so a run that's still going is never cut short. In milliseconds. */
export const TURN_LEASE_MS = 11 * 60_000;

/** Whether a reply is still working after its lease ran out, by its createdAt (ms). */
export const turnStalled = (m: { status: string; createdAt: number }, now: number): boolean => m.status === 'working' && now - m.createdAt > TURN_LEASE_MS;
