/**
 * G-MODELLO (6/12): fifteen generated agents shared one `name`, OpenCode could not find the one that was chosen,
 * and the session started on another model without any error. What the launch command printed proves nothing:
 * after every launch the model and the agent the panel really shows are read and compared with the ones chosen.
 */

export interface ExpectedLaunch {
  /** Claude family alias (`sonnet`, `opus`, `haiku`, or a full `claude-...` id) or an OpenCode model id (`provider/model`). */
  model: string;
  /** Name of the agent the route chose, when it has one (OpenCode agents are picked by name). */
  agentName?: string;
}

export type PanelVerdict =
  | { status: 'match'; detail: string }
  | { status: 'mismatch'; detail: string }
  /** The panel does not show a model yet: ask again on the next poll. */
  | { status: 'unknown'; detail: string };

const CLAUDE_FAMILIES = ['opus', 'sonnet', 'haiku', 'fable'] as const;
/** The agent OpenCode falls back to when the requested name is unknown, and the other defaults seen in panels. */
const FALLBACK_AGENT_LINE = /(?:^|\s)(?:agent|mode)\s*[:=]?\s*(build|plan)\b|\bBuild\b\s*[·•|]/i;

function familyOf(model: string): string | undefined {
  const lower = model.toLowerCase();
  return CLAUDE_FAMILIES.find((family) => lower.includes(family));
}

/** `provider/model-id:tag` becomes `model-id`: the part a panel prints. */
function modelToken(model: string): string {
  return model.toLowerCase().split('/').pop()!.split(':')[0];
}

/** Families named in the panel text, so a pane that opened on Fable is seen whatever was asked. */
function familiesShown(text: string): string[] {
  const lower = text.toLowerCase();
  return CLAUDE_FAMILIES.filter((family) => new RegExp(`\\b${family}\\b`).test(lower));
}

/** Compares what the panel shows (its last lines) with what the route chose. */
export function verifyPanelIdentity(expected: ExpectedLaunch, panelLines: string[]): PanelVerdict {
  const text = panelLines.join('\n');
  if (!text.trim()) return { status: 'unknown', detail: 'the panel shows nothing yet' };
  const lower = text.toLowerCase();

  const wantedFamily = familyOf(expected.model);
  if (wantedFamily) {
    const shown = familiesShown(text);
    if (shown.includes('fable') && wantedFamily !== 'fable') {
      return { status: 'mismatch', detail: `the panel shows Fable but ${wantedFamily} was chosen` };
    }
    if (shown.includes(wantedFamily)) {
      const others = shown.filter((f) => f !== wantedFamily);
      // Another family named next to the right one is usually a subagent or a note; only a panel with none of ours is wrong.
      return { status: 'match', detail: others.length ? `${wantedFamily} shown (also ${others.join(', ')} named)` : `${wantedFamily} shown` };
    }
    if (shown.length > 0) return { status: 'mismatch', detail: `the panel shows ${shown.join(', ')} but ${wantedFamily} was chosen` };
    return { status: 'unknown', detail: 'the panel does not name a model family yet' };
  }

  const token = modelToken(expected.model);
  if (expected.agentName && FALLBACK_AGENT_LINE.test(text) && !lower.includes(expected.agentName.toLowerCase())) {
    return { status: 'mismatch', detail: `the panel shows the default agent, not ${expected.agentName}: the agent name was not found` };
  }
  if (token && lower.includes(token)) return { status: 'match', detail: `model ${token} shown` };
  if (FALLBACK_AGENT_LINE.test(text) || /\b(?:model|modello)\b/i.test(text)) {
    return { status: 'mismatch', detail: `the panel shows a model, but not ${token}` };
  }
  return { status: 'unknown', detail: 'the panel does not name a model yet' };
}

/** How long the panel may stay silent about its model before that silence itself counts as a failure. */
export const MODEL_READ_GRACE_MS = 3 * 60 * 1000;

/** Verdict to act on: a panel that never shows a model within the grace time is a mismatch, not a pass. */
export function modelVerdictAfterGrace(verdict: PanelVerdict, launchedAtMs: number, nowMs: number): PanelVerdict {
  if (verdict.status !== 'unknown') return verdict;
  if (nowMs - launchedAtMs < MODEL_READ_GRACE_MS) return verdict;
  return { status: 'mismatch', detail: `${verdict.detail} after ${Math.round(MODEL_READ_GRACE_MS / 60000)} minutes: the model cannot be confirmed` };
}
