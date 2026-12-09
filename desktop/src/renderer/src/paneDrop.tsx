// Dropping files anywhere on an agent or chat pane attaches them to that pane's composer, focused or not and empty or
// not. The composer hands the pane its own attach (useDropInto), so type, size and count checks stay the composer's. A
// drop something inside the pane already took (the composer's own handler, an editor) is left to it.
import { createContext, useContext, useEffect, useRef, useState, type DragEvent, type ReactElement, type ReactNode } from 'react';
import { dragsFiles } from './uploads';

type Attach = (files: FileList) => void;

const Slot = createContext<{ current: Attach | null } | null>(null);

/** Lets a file dropped anywhere on the surrounding DropPane reach this composer; null while it can't take one. */
export function useDropInto(attach: Attach | null): void {
  const slot = useContext(Slot);
  useEffect(() => {
    if (!slot) return;
    slot.current = attach;
    return () => {
      if (slot.current === attach) slot.current = null;
    };
  });
}

/** An agent or chat pane (an <article>) that takes file drops for its composer and highlights while one is over it. */
export function DropPane({ className, label, children }: { className: string; label: string; children: ReactNode }): ReactElement {
  const slot = useRef<Attach | null>(null);
  const [over, setOver] = useState(false);
  const hover = (e: DragEvent) => {
    if (!slot.current || !dragsFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setOver(true);
  };
  return (
    <article
      className={over ? `${className} pane-drop` : className}
      aria-label={label}
      onDragEnter={hover}
      onDragOver={hover}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        setOver(false);
        const attach = slot.current;
        if (e.defaultPrevented || !attach || !e.dataTransfer.files.length) return;
        e.preventDefault();
        attach(e.dataTransfer.files);
      }}
    >
      <Slot.Provider value={slot}>{children}</Slot.Provider>
    </article>
  );
}

/**
 * Files dropped where nothing takes them do nothing, instead of the window opening the file. Rich-text editors keep
 * the browser's own handling, since they take their drops from it.
 */
export function guardFileDrops(): void {
  const refuse = (e: globalThis.DragEvent) => {
    if (e.defaultPrevented || !e.dataTransfer || !dragsFiles({ dataTransfer: e.dataTransfer })) return;
    if ((e.target as HTMLElement | null)?.isContentEditable) return;
    e.preventDefault();
    if (e.type === 'dragover') e.dataTransfer.dropEffect = 'none';
  };
  window.addEventListener('dragover', refuse);
  window.addEventListener('drop', refuse);
}
