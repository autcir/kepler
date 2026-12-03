// What opens, minimizes and closes the yoji Agent panel on Mac. ⌘J and the sidebar row toggle it; from the pill a
// minimized panel left in the corner, they open it again. The minimize button folds it to that pill. Esc and the ×
// close it. A click on the app behind it does not:
// People kept losing the panel every time they reached for a task. The × is a button in the panel, so it never
// comes through here. An open ⋯ menu on a card takes the first Esc, and a field outside the panel keeps its own Esc.
//
// Opening the panel never puts you in the composer, so the app's single-key shortcuts keep working: focus lands on the
// panel itself. From there Enter starts typing, Esc in the composer steps back out to the panel, and Esc again closes.

export interface AgentState {
  agent: boolean;
  agentMin: boolean;
}

/** ⌘J and the sidebar row: the open panel closes; a closed or minimized one opens, on the same chat. */
export const agentToggled = (s: Pick<AgentState, 'agent' | 'agentMin'>): Pick<AgentState, 'agent' | 'agentMin'> =>
  s.agent && !s.agentMin ? { agent: false, agentMin: false } : { agent: true, agentMin: false };

/** Whether the full panel is on screen: open and not minimized. The sidebar row lights only then. */
export const agentPanelShown = (s: AgentState): boolean => s.agent && !s.agentMin;

export interface DismissWorld {
  /** A dialog is up, so Esc belongs to that. */
  covered: boolean;
  /** The panel's ⋯ menu is open. */
  menuOpen: boolean;
  /** Focus is in a field that isn't inside the panel. */
  fieldOutside: boolean;
  /** Focus is in a field inside the panel: the composer, or a draft being edited. */
  fieldInside?: boolean;
  /** Focus is on the panel itself, not on a field or button in it. ⌘J and a click on the chat leave it there. */
  onPanel?: boolean;
}

/** What a keydown does to the panel: close it, step out of its field back to the panel, or start typing. */
export type PanelKey = 'close' | 'leave' | 'type';

type Keydown = Pick<KeyboardEvent, 'key' | 'isComposing'> & Partial<Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>>;

/**
 * Esc in a field inside the panel leaves the field for the panel; Esc anywhere else closes it, unless a dialog, its ⋯
 * menu or a field outside it claims the Esc. A plain Enter on the panel itself goes to the composer. Every other key is
 * the app's.
 */
export function panelKey(e: Keydown, world: DismissWorld): PanelKey | null {
  if (e.isComposing || world.covered || world.menuOpen) return null;
  if (e.key === 'Escape') return world.fieldInside ? 'leave' : world.fieldOutside ? null : 'close';
  if (e.key === 'Enter' && world.onPanel && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) return 'type';
  return null;
}

/**
 * Where focus goes when the panel opens, shows another chat or closes. Open: onto the panel, unless you're already typing
 * in one of its fields. Closed: back to the app, if it was in the panel. Never into the composer.
 */
export function panelFocus(onScreen: boolean, at: { inPanel: boolean; inField: boolean }): 'panel' | 'app' | null {
  if (!onScreen) return at.inPanel ? 'app' : null;
  return at.inPanel && at.inField ? null : 'panel';
}

/** A click never closes the panel, wherever it lands. The panel used to close on a click outside it. */
export function clickCloses(_target: EventTarget | null): boolean {
  return false;
}

/**
 * The panel's key and dismiss listeners: Esc closes it, a click does not. `world` is read at the keydown, from the key's
 * target, so a menu that opened after the listener was attached still takes the Esc. Leaving a field lets the field's own Esc run
 * too (a draft being edited cancels); closing and typing stop the key there, so the view behind never sees it.
 */
export function bindAgentDismiss(world: (target: EventTarget | null) => DismissWorld, close: () => void, focus?: { leave: () => void; type: () => void }): () => void {
  const onKey = (e: KeyboardEvent) => {
    const act = panelKey(e, world(e.target));
    if (!act) return;
    e.preventDefault();
    if (act === 'leave') return focus?.leave();
    e.stopPropagation();
    if (act === 'close') close();
    else focus?.type();
  };
  const onClick = (e: MouseEvent) => {
    if (clickCloses(e.target)) close();
  };
  window.addEventListener('keydown', onKey, true);
  document.addEventListener('mousedown', onClick);
  return () => {
    window.removeEventListener('keydown', onKey, true);
    document.removeEventListener('mousedown', onClick);
  };
}
