import { useRef, useState, type DragEvent, type ReactElement, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, FolderMinus, FolderPlus, Folders, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import type { ProjectFolder } from '../../../../shared/projectFolders';
import { conversationMenuAnchor, fixedMenuStyle, type MenuAnchor } from '../menuAnchor';
import { folderChoices, projectsIn, type FolderNode } from '../projectFolderTree';
import type { ProjectFolderActions } from '../useProjectFolders';

/** What a dragged project carries. */
const DRAGGED = 'application/x-kepler-project';
const CLOSED_KEY = 'kepler.projectFolders.closed';

export const dragProject = (event: DragEvent, projectId: string): void => {
  event.dataTransfer.setData(DRAGGED, projectId);
  event.dataTransfer.effectAllowed = 'move';
};

/** What makes a place take a dragged project. */
export function dropZone(onPlace: (projectId: string) => void): Pick<React.HTMLAttributes<HTMLElement>, 'onDragOver' | 'onDragLeave' | 'onDrop'> {
  const light = (event: DragEvent<HTMLElement>, on: boolean): void => {
    if (on) event.currentTarget.dataset.drop = 'true';
    else delete event.currentTarget.dataset.drop;
  };
  return {
    onDragOver: (event) => {
      if (!event.dataTransfer.types.includes(DRAGGED)) return;
      event.preventDefault();
      event.stopPropagation();
      light(event, true);
    },
    onDragLeave: (event) => light(event, false),
    onDrop: (event) => {
      const id = event.dataTransfer.getData(DRAGGED);
      light(event, false);
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      onPlace(id);
    },
  };
}

export function readClosed(): Set<string> {
  try {
    const kept: unknown = JSON.parse(window.localStorage.getItem(CLOSED_KEY) ?? '[]');
    return new Set(Array.isArray(kept) ? kept.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function keepClosed(closed: Set<string>): void {
  try {
    window.localStorage.setItem(CLOSED_KEY, JSON.stringify([...closed]));
  } catch {
    // A browser that keeps nothing opens every folder the next time.
  }
}

/** One line to write a name: Enter keeps it, Escape leaves it. */
export function NameLine({ label, start = '', onDone }: { label: string; start?: string; onDone: (name: string | null) => void }): ReactElement {
  const [name, setName] = useState(start);
  const done = useRef(false);
  const finish = (keep: boolean): void => {
    if (done.current) return;
    done.current = true;
    const next = name.trim().replace(/\s+/g, ' ');
    onDone(keep && next && next !== start ? next : null);
  };
  return (
    <input
      className="kp-ag-ws-rename kp-folder-name cc-input"
      autoFocus
      maxLength={60}
      aria-label={label}
      placeholder={label}
      value={name}
      onChange={(event) => setName(event.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        finish(event.key === 'Enter');
      }}
    />
  );
}

/** The entries "Move to folder" of the menu of a project. */
export function MoveToFolder({ folders, projectId, actions, onDone, onNew }: {
  folders: ProjectFolder[];
  projectId: string;
  actions: ProjectFolderActions;
  onDone: () => void;
  onNew: () => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const home = folders.find((folder) => folder.projectIds.includes(projectId))?.id;
  const pick = (folderId: string | null): void => {
    onDone();
    void actions.place([projectId], folderId);
  };
  return (
    <>
      <button type="button" role="menuitem" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Folders size={13} aria-hidden="true" />
        <span>Move to folder</span>
        {open ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
      </button>
      {open && (
        <div className="kp-folder-choices" role="group" aria-label="Folders">
          {folderChoices(folders).map((choice) => (
            <button key={choice.id} type="button" role="menuitemradio" aria-checked={choice.id === home} onClick={() => pick(choice.id)}>
              <span className="kp-ag-truncate" translate="no">{choice.label}</span>
            </button>
          ))}
          <button type="button" role="menuitem" onClick={onNew}>
            <FolderPlus size={13} aria-hidden="true" />
            <span>New folder</span>
          </button>
          {home && (
            <button type="button" role="menuitem" onClick={() => pick(null)}>
              <FolderMinus size={13} aria-hidden="true" />
              <span>Take out of the folder</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}

interface FolderRowProps<G> {
  node: FolderNode<G>;
  /** The folders beside it, in order. */
  beside: number;
  at: number;
  actions: ProjectFolderActions;
  closed: Set<string>;
  onToggle: (id: string) => void;
  menu: string | null;
  onMenu: (key: string | null) => void;
  renderGroup: (group: G) => ReactNode;
  /** While the list is filtered every folder is open. */
  forceOpen: boolean;
}

export function FolderRow<G>(props: FolderRowProps<G>): ReactElement {
  const { node, beside, at, actions, closed, onToggle, menu, onMenu, renderGroup, forceOpen } = props;
  const { folder } = node;
  const [writing, setWriting] = useState<'name' | 'child' | null>(null);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const open = forceOpen || !closed.has(folder.id);
  const key = `folder-${folder.id}`;
  const menuOpen = menu === key;
  const count = projectsIn(node).length;
  const act = (what: () => void) => (): void => {
    onMenu(null);
    what();
  };
  return (
    <div className={`kp-folder${menuOpen ? ' menu-open' : ''}`} {...dropZone((id) => void actions.place([id], folder.id))}>
      <div className="kp-ag-ws-row kp-folder-row">
        {writing === 'name' ? (
          <NameLine label="Folder name" start={folder.name} onDone={(name) => { setWriting(null); if (name) void actions.rename(folder.id, name); }} />
        ) : (
          <button type="button" className="kp-ag-ws-trigger" aria-expanded={open} onClick={() => onToggle(folder.id)}>
            {open ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
            <span className="kp-ag-truncate" translate="no">{folder.name}</span>
            <span className="kp-folder-count cc-num" aria-label={`${count} projects`}>{count}</span>
          </button>
        )}
        <div className="kp-ag-ws-actions">
          <button
            type="button"
            className="kp-ag-ws-plus kp-conv-menu-btn kp-project-menu-btn"
            aria-label={`Folder actions for ${folder.name}`}
            title={`Folder actions for ${folder.name}`}
            aria-expanded={menuOpen}
            onClick={(event) => {
              onMenu(menuOpen ? null : key);
              setAnchor(menuOpen ? null : conversationMenuAnchor(event.currentTarget));
            }}
          >
            <MoreVertical size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      {menuOpen && (
        <div className="kp-conv-popover kp-project-popover" role="menu" data-placement={anchor?.placement ?? 'below'} style={fixedMenuStyle(anchor, 200)}>
          {!folder.parentId && (
            <button type="button" role="menuitem" onClick={act(() => { if (closed.has(folder.id)) onToggle(folder.id); setWriting('child'); })}>
              <FolderPlus size={13} aria-hidden="true" />
              <span>New folder inside</span>
            </button>
          )}
          <button type="button" role="menuitem" onClick={act(() => setWriting('name'))}>
            <Pencil size={13} aria-hidden="true" />
            <span>Rename</span>
          </button>
          {at > 0 && (
            <button type="button" role="menuitem" onClick={act(() => void actions.move(folder.id, at - 1))}>
              <ArrowUp size={13} aria-hidden="true" />
              <span>Move up</span>
            </button>
          )}
          {at < beside - 1 && (
            <button type="button" role="menuitem" onClick={act(() => void actions.move(folder.id, at + 1))}>
              <ArrowDown size={13} aria-hidden="true" />
              <span>Move down</span>
            </button>
          )}
          <button type="button" role="menuitem" onClick={act(() => void actions.remove(folder.id))}>
            <Trash2 size={13} aria-hidden="true" />
            <span>Remove folder, keep the projects</span>
          </button>
        </div>
      )}
      {open && (
        <div className="kp-folder-inside">
          {writing === 'child' && (
            <NameLine label="Folder name" onDone={(name) => { setWriting(null); if (name) void actions.create(name, folder.id); }} />
          )}
          {node.folders.map((child, index) => (
            <FolderRow key={child.folder.id} {...props} node={child} beside={node.folders.length} at={index} />
          ))}
          {node.groups.map(renderGroup)}
          {count === 0 && writing !== 'child' && node.folders.length === 0 && <p className="kp-folder-empty">Drag a project here</p>}
        </div>
      )}
    </div>
  );
}
