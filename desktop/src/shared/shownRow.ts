// Which row a list-and-pane view (Mac Agents, Mac Inbox) shows in its pane. Updates reorder these lists all the time:
// a Captain or chat that posts sorts to the top, a new agent appears above the rest, a poll or reconnect brings a fresh
// order, a finished chat moves to Archived. None of that may change what's on screen. Only you do, by picking a row.
import type { PanelSection } from './agentsPanel';

/**
 * The row to show: `picked` (the row you chose) while it's still a row, else `kept` (the row already on screen) while
 * it's still a row, else the first of `first` (the list as drawn), which is only for arriving on an empty pane.
 * `rows` is every row the view could show, including ones an update moved out of sight (Archived), or null while the
 * lists are still loading (a launch), when nothing has left yet and the pane stays on `picked` or `kept`.
 */
export function shownRow(picked: string | null, rows: readonly string[] | null, kept: string | null, first: readonly string[] = rows ?? []): string | null {
  if (!rows) return picked ?? kept;
  if (picked && rows.includes(picked)) return picked;
  if (kept && rows.includes(kept)) return kept;
  return first[0] ?? null;
}

/**
 * The agents panel as row keys: `order` is what the list draws (panelSections: Pinned, Captains and Chats, or the
 * starter row), or only Archived while it's open, for J/K and arriving; `rows` is every row, Archived included, for
 * keeping a row on screen.
 */
export function agentRows(sections: readonly PanelSection<{ id: string }, { key: string }>[], cleared: readonly { id: string }[], archived: readonly { key: string }[], showArchived: boolean): { order: string[]; rows: string[] } {
  const cap = (c: { id: string }) => `capy:${c.id}`, key = (c: { key: string }) => c.key;
  const live = sections.flatMap((s) => (s.starter ? ['starter'] : [...s.agents.map(cap), ...s.chats.map(key)]));
  const hidden = [...cleared.map(cap), ...archived.map(key)];
  return { order: showArchived ? hidden : live, rows: [...live, ...hidden] };
}
