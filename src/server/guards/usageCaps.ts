import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * G-TETTI (6/12 16:15): nine Opus sessions were opened on a customer's Claude plan and the 5-hour window reached 92%.
 * The owner's ceiling is 85% of the week and 85% of the 5 hours, and it is never crossed. Before every Claude launch
 * the real usage is read; near the ceiling nothing starts. On a customer's subscription there are at most two
 * Sonnet sessions and no subagent at all.
 */

export const USAGE_CEILING_PCT = 85;
/** Launches stop this many points before the ceiling: a started session keeps consuming. */
export const USAGE_MARGIN_PCT = 5;
export const MAX_CUSTOMER_SESSIONS = 2;
/** A reading older than this is not a reading: the window moves every minute. */
export const USAGE_MAX_AGE_MS = 15 * 60 * 1000;

export interface ClaudeUsage {
  /** Whose subscription the pane would use. */
  account: 'owner' | 'customer';
  /** Percent of the weekly allowance already used. */
  weekPct: number;
  /** Percent of the 5-hour window already used. */
  fiveHourPct: number;
  /** ISO time of the reading. */
  updatedAt: string;
}

export function usageFilePath(env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  return env.KEPLER_USAGE_FILE?.trim() || join(home, '.cache', 'er0s-porta', 'uso-claude.json');
}

/** True on a customer's node, where the plan belongs to the customer and is shared with their own agents. */
export function isCustomerNode(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.KEPLER_CUSTOMER_NODE === '1';
}

/** Reads the usage file. Anything unreadable or malformed is `undefined`: the caller decides what no reading means. */
export function readClaudeUsage(path = usageFilePath()): ClaudeUsage | undefined {
  try {
    if (!existsSync(path) || !statSync(path).isFile()) return undefined;
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<ClaudeUsage>;
    const pct = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined);
    const weekPct = pct(raw.weekPct);
    const fiveHourPct = pct(raw.fiveHourPct);
    if (weekPct === undefined || fiveHourPct === undefined || typeof raw.updatedAt !== 'string' || Number.isNaN(Date.parse(raw.updatedAt))) return undefined;
    return { account: raw.account === 'customer' ? 'customer' : 'owner', weekPct, fiveHourPct, updatedAt: raw.updatedAt };
  } catch {
    return undefined;
  }
}

export interface LaunchCapInput {
  usage: ClaudeUsage | undefined;
  /** True when the pane would run on a customer's subscription (customer node, or the reading says so). */
  customer: boolean;
  /** Claude panes alive now (running or awaiting input), counted at the source. */
  liveClaudeSessions: number;
  /** The model alias or id the pane would start with. */
  model: string;
  nowMs?: number;
}

/** Reason a Claude launch must not happen now, or undefined when it may go. */
export function launchCapReason(input: LaunchCapInput): string | undefined {
  const { usage } = input;
  const nowMs = input.nowMs ?? Date.now();
  const customer = input.customer || usage?.account === 'customer';
  if (!usage) {
    // The owner's own plan without a reading is a warning for the caller; a customer's plan without a reading is a stop.
    return customer ? 'the real usage of the customer plan cannot be read, so no Claude session starts' : undefined;
  }
  if (nowMs - Date.parse(usage.updatedAt) > USAGE_MAX_AGE_MS) {
    return customer ? 'the usage reading is older than 15 minutes: read it again before launching' : undefined;
  }
  const stop = USAGE_CEILING_PCT - USAGE_MARGIN_PCT;
  if (usage.weekPct >= stop) return `the week is at ${usage.weekPct}% (ceiling ${USAGE_CEILING_PCT}%, launches stop at ${stop}%)`;
  if (usage.fiveHourPct >= stop) return `the 5-hour window is at ${usage.fiveHourPct}% (ceiling ${USAGE_CEILING_PCT}%, launches stop at ${stop}%)`;
  if (customer) {
    if (!/sonnet/i.test(input.model)) return `a customer plan runs Sonnet only, not ${input.model}`;
    if (input.liveClaudeSessions >= MAX_CUSTOMER_SESSIONS) {
      return `${input.liveClaudeSessions} Claude sessions already run on the customer plan (limit ${MAX_CUSTOMER_SESSIONS})`;
    }
  }
  return undefined;
}

/** Subagents burn the plan in parallel (12 in one hour on 5/12): off for every customer pane. */
export const SUBAGENT_TOOLS: readonly string[] = ['Task', 'Agent'];
