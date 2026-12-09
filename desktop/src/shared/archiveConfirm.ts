// Asking before an archive from Agents, on both apps: "Archive Halcyon?" first, and only a deliberate yes archives
// (the Undo toast still follows). The Mac shows it as a small popover on the row; the phone as the system action sheet.
// Bringing a chat or a Captain back from Archived never asks.
import { t } from './i18n';
import { SLIDE_MS } from './motion';

/** What an archive asks about: the row it belongs to, the name the question says, and the archive itself. */
export interface ArchiveAsk {
  key: string;
  name: string;
  run: () => void;
  /** What the Mac's popover hangs from when it isn't the row, like the chat header's Archive button. */
  anchor?: Element | null;
}

export interface ArchiveQuestion extends ArchiveAsk {
  id: number;
  at: number;
}

/** Return and a click archive only once the confirm has finished arriving, so a typed "sure⏎" or a double-click can't. */
export const CONFIRM_ARM_MS = SLIDE_MS;

export const archiveTitle = (name: string): string => t('agents.archive.title', { name });

export type ConfirmKey = 'archive' | 'cancel' | 'hold' | 'swap';

const IDLE = new Set(['Shift', 'Meta', 'Control', 'Alt', 'CapsLock', 'Fn']);

/**
 * What a key does while the confirm is up. Return archives (or cancels once Tab has moved to Cancel), Esc cancels and
 * Tab swaps the default. E again, a held key and a bare modifier do nothing, so a double or held E never archives. Any
 * other key cancels, so a word typed outside the composer can't confirm on its way to Return.
 */
export function confirmKey(e: { key: string; repeat?: boolean }, armed: boolean, onCancel = false): ConfirmKey {
  if (e.key === 'Escape') return 'cancel';
  if (e.key === 'Enter') return e.repeat || !armed ? 'hold' : onCancel ? 'cancel' : 'archive';
  if (e.key === 'Tab') return 'swap';
  if (e.repeat || IDLE.has(e.key) || e.key.toLowerCase() === 'e') return 'hold';
  return 'cancel';
}

/** The one question Agents can have open, as a tiny store the popover subscribes to. Its clock only measures the arm delay, so it's monotonic. */
export function createArchiveConfirm(clock: () => number = () => performance.now()) {
  let open: ArchiveQuestion | null = null;
  let n = 0;
  const subs = new Set<() => void>();
  const set = (q: ArchiveQuestion | null) => {
    open = q;
    for (const f of subs) f();
  };
  const armed = () => !!open && clock() - open.at >= CONFIRM_ARM_MS;
  const cancel = () => void (open && set(null));
  /** Archives once: the question closes before its archive runs, so a second Return or click finds nothing to confirm. */
  const confirm = (): boolean => {
    if (!open || !armed()) return false;
    const { run } = open;
    set(null);
    run();
    return true;
  };
  return {
    get: (): ArchiveQuestion | null => open,
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    ask: (a: ArchiveAsk) => set({ ...a, id: ++n, at: clock() }),
    armed,
    confirm,
    cancel,
    key(e: { key: string; repeat?: boolean }, onCancel = false): ConfirmKey {
      const k = confirmKey(e, armed(), onCancel);
      if (k === 'archive') confirm();
      if (k === 'cancel') cancel();
      return k;
    },
  };
}

export type ArchiveConfirm = ReturnType<typeof createArchiveConfirm>;
