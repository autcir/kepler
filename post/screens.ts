// The Mac screens Yoji Post renders, each a page of the real app in a fixed state.
import { CANVAS, CANVAS_NAME } from '../src/shared/canvasAgent';
export interface MacScreen {
  id: string;
  title: string;
  route: 'agents' | 'inbox' | 'tasks' | 'cal';
  ui: Record<string, unknown>;
  prefs?: Record<string, unknown>;
}

export const MAC_SCREENS: MacScreen[] = [
  { id: 'mac-agents', title: `Agents list with an ${CANVAS_NAME} chat`, route: 'agents', ui: { agentChat: `${CANVAS}:cv_orbit:ch_film` } },
  { id: 'mac-captain', title: 'Captain chat with image, video and audio', route: 'agents', ui: { agentChat: 'capy:cap_halcyon' } },
  { id: 'mac-inbox', title: 'Inbox', route: 'inbox', ui: { inboxFocus: 'i1' } },
  { id: 'mac-board', title: 'Task board', route: 'tasks', ui: {}, prefs: { layout: 'board', group: 'status', hidden: ['blocked', 'done', 'canceled'] } },
  { id: 'mac-calendar', title: 'Calendar week', route: 'cal', ui: { calView: 'week' } },
  { id: 'mac-flight', title: 'In flight panel beside the Captain chat', route: 'agents', ui: { agentChat: 'capy:cap_halcyon' }, prefs: { flight: true } },
];

export const screenFor = (id: string | null): MacScreen => MAC_SCREENS.find((s) => s.id === id) ?? MAC_SCREENS[0]!;
