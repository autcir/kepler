// Archiving a chat or a Captain from Agents, as one undo step said in a toast with Undo, on both apps. Undo puts
// back what archiving took away (the pin, and a chat's unread), so the row returns as it was; selection is never moved.
import type { Chat } from './agents';
import type { CapyChat } from './agentsPanel';
import type { Captain } from './captains';
import { integrationError, type IntegrationsSource } from './integrations';
import { t } from './i18n';

/** Each app's undo stack and toasts, which archiving reports through (the same shape In flight's moves use). */
export interface ArchiveUndoUi {
  pushUndoStep(revert: () => Promise<boolean>): () => void;
  invalidateToastUndo(): void;
  /** The toast with Undo, like "Archived Halcyon". */
  archived(name: string): void;
  failed(text: string): void;
}

/**
 * Runs `forward` as one undo step: the toast says it at once, and ⌘Z or the toast's Undo runs `back` once `forward`
 * has landed. If the backend refuses the archive, the step and the toast's Undo go and the failure is said instead.
 */
function archiveUndoable(name: string, forward: () => Promise<unknown>, back: () => Promise<unknown>, ui: ArchiveUndoUi): Promise<void> {
  let landed: Promise<string | null> = Promise.resolve(null);
  const drop = ui.pushUndoStep(async () => {
    if (await landed) return false;
    try {
      await back();
      return true;
    } catch (e) {
      ui.failed(t('agents.archive.bringBackFailed', { name, error: integrationError(e) }));
      return false;
    }
  });
  ui.archived(name);
  landed = forward().then(() => null, (e: unknown) => integrationError(e));
  return landed.then((e) => {
    if (!e) return;
    drop();
    ui.invalidateToastUndo();
    ui.failed(t('agents.archive.failed', { name, error: e }));
  });
}

/** Archives an agent chat in yoji (the agent keeps it); undo brings it back pinned and unread if it was. */
export function archiveChatUndoable(source: IntegrationsSource, chat: Chat, ui: ArchiveUndoUi): Promise<void> {
  const unread = chat.turns.some((t) => !t.read);
  return archiveUndoable(chat.title, () => source.archiveChat(chat.ref), () => Promise.all([
    source.archiveChat(chat.ref, false),
    ...(chat.pinnedAt ? [source.pinChat(chat.ref, true)] : []),
    ...(unread ? [source.reviewChat(chat.ref, false)] : []),
  ]), ui);
}

/** Archives a Captain in yoji (Capy is untouched); undo brings it back, pinned if it was. */
export function archiveCaptainUndoable(source: IntegrationsSource, captain: Captain, ui: ArchiveUndoUi): Promise<void> {
  return archiveUndoable(captain.name, () => source.clearCaptain(captain, true), () => Promise.all([
    source.clearCaptain(captain, false),
    ...(captain.pinnedAt ? [source.pinCaptain(captain.id, true)] : []),
  ]), ui);
}

/** Archives a Capy chat in yoji (Capy keeps the thread); undo brings it back, pinned if it was. */
export function archiveCapyChatUndoable(source: IntegrationsSource, chat: CapyChat, ui: ArchiveUndoUi): Promise<void> {
  return archiveUndoable(chat.title, () => source.archiveCapyChat!(chat.id, true), () => Promise.all([
    source.archiveCapyChat!(chat.id, false),
    ...(chat.pinnedAt ? [source.pinCapyChat!(chat.id, true)] : []),
  ]), ui);
}

/** How long E stays quiet on the row an archive just moved you to. */
export const ARCHIVE_GUARD_MS = 600;

/** The row the selection moves to when the shown one is archived: the next one, else the one before. */
export const neighbourOf = (order: readonly string[], key: string): string | null => {
  const i = order.indexOf(key);
  return order[i + 1] ?? order[i - 1] ?? null;
};

/**
 * Stops one E from archiving a run of chats: after E archives the shown row and the selection lands on its neighbour,
 * E on that neighbour is ignored for ARCHIVE_GUARD_MS. Only that row is held, so J, K or a click to another row and
 * then E archives at once, and the neighbour itself can be archived as soon as you've had time to see it.
 */
export function createArchiveGuard(ms = ARCHIVE_GUARD_MS, clock: () => number = Date.now): { hold(key: string | null): void; blocks(key: string | null): boolean } {
  let held: { key: string; until: number } | null = null;
  return {
    hold: (key) => void (held = key ? { key, until: clock() + ms } : null),
    blocks: (key) => !!held && !!key && held.key === key && clock() < held.until,
  };
}
