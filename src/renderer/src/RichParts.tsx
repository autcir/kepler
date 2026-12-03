// The pieces every rich text editor shares (documents and task descriptions): the selection toolbar
// with formatting and links, the slash menu, and the tasks behind task chips and the "@" picker.
import { NodeSelection } from '@tiptap/pm/state';
import { useEditorState, type Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import type { MentionTask } from '../../shared/documentContent';
import type { Model } from '../../shared/model';
import { idOf, PREFIX } from '../../shared/types';
import { act, getConn, getModel, subscribeModel } from './data';
import { editLinkTr, linkAt, linkHref, pickMention, selectBlock, type LinkSpan, type MentionState, type SlashState, type TaskMentions } from './documentEditor';
import { I, StatusIcon } from './icons';
import { toast } from './store';
import { openTask } from './Tabs';
import { keyText } from './platform';
import { blockLabel } from '../../shared/documentBlocks';
import { t as tr } from '../../shared/i18n';
import { useT } from '../../shared/i18n/react';
import { Rich } from './layers/SettingsLanguage';

let listed: { model: Model; tasks: MentionTask[] } | null = null;

/** The Mac's tasks for chips and the "@" picker; a picked Create makes a plain todo, undoable like quick add. */
export const taskMentions: TaskMentions = {
  list: () => {
    if (!getConn().ready) return null;
    const model = getModel();
    if (listed?.model !== model) listed = { model, tasks: model.tasks.map((t) => ({ id: t._id, num: t.num, title: t.title, status: t.status })) };
    return listed.tasks;
  },
  subscribe: (listener) => subscribeModel(listener),
  open: (id) => openTask(id),
  create: (title) => {
    const num = getModel().nextNum;
    return act({ kind: 'createTask', task: { title, status: 'todo', priority: 0, tags: [], length: 60, notes: '', link: '' } }, <Rich text={tr('tasks.toast.created')} parts={{ id: <span className="id">{`${PREFIX}-${num}`}</span> }} />).then((r) => r?.taskId ?? null);
  },
};

const linkIcon = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
    <path d="M6 8a2.5 2.5 0 0 0 3.5 0l2-2A2.5 2.5 0 0 0 8 2.5l-.75.75M8 6a2.5 2.5 0 0 0-3.5 0l-2 2A2.5 2.5 0 0 0 6 11.5l.75-.75" />
  </svg>
);

const taskIcon = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="7" cy="7" r="5.25" />
    <path d="M7 4.75v4.5M4.75 7h4.5" />
  </svg>
);

const unlinkIcon = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
    <path d="M8.2 5.3 9.9 3.6a2.1 2.1 0 0 1 3 3L11.2 8.3M5.8 8.7 4.1 10.4a2.1 2.1 0 0 1-3-3L2.8 5.7M5 1.5v2M1.5 5h2M9 12.5v-2M12.5 9h-2" />
  </svg>
);

const HOVER_MS = 250;

/**
 * The link card: hovering a link, or putting the caret in one, shows where it goes
 * (click to open) with Copy, Edit and Remove link. Edit swaps in the URL field: Enter saves, Esc
 * cancels, and an empty URL removes the link. Both changes are one undo step. `editRequest` is ⌘K
 * with the caret in a link, which opens the field straight away.
 */
function LinkCard({ editor, editRequest, onEditRequested }: { editor: Editor; editRequest: boolean; onEditRequested: () => void }): ReactElement | null {
  const t = useT();
  const caret = useEditorState({
    editor,
    selector: ({ editor: e }) => (e.isFocused && e.state.selection.empty ? linkAt(e.state, e.state.selection.from) : null),
  });
  const [hover, setHover] = useState<LinkSpan | null>(null), [editing, setEditing] = useState<LinkSpan | null>(null);
  const [value, setValue] = useState(''), [bad, setBad] = useState(false), [, reposition] = useState(0);
  const timers = useRef<{ show?: ReturnType<typeof setTimeout>; hide?: ReturnType<typeof setTimeout> }>({});
  const keep = () => clearTimeout(timers.current.hide);
  const leave = () => {
    clearTimeout(timers.current.show);
    timers.current.hide = setTimeout(() => setHover(null), HOVER_MS);
  };
  useEffect(() => {
    const dom = editor.view.dom, t = timers.current;
    const anchor = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]:not([data-file])') : null);
    const over = (e: MouseEvent) => {
      const a = anchor(e.target);
      if (!a || !dom.contains(a)) return;
      keep();
      clearTimeout(t.show);
      t.show = setTimeout(() => setHover(linkAt(editor.state, editor.view.posAtDOM(a, 0))), HOVER_MS);
    };
    const out = (e: MouseEvent) => {
      const a = anchor(e.target);
      if (a && !a.contains(e.relatedTarget as Node | null)) leave();
    };
    const changed = ({ transaction }: { transaction: { docChanged: boolean } }) => { if (transaction.docChanged) setHover(null); };
    const moved = () => reposition((n) => n + 1);
    dom.addEventListener('mouseover', over);
    dom.addEventListener('mouseout', out);
    editor.on('transaction', changed);
    globalThis.addEventListener('scroll', moved, true);
    globalThis.addEventListener('resize', moved);
    return () => {
      clearTimeout(t.show);
      clearTimeout(t.hide);
      dom.removeEventListener('mouseover', over);
      dom.removeEventListener('mouseout', out);
      editor.off('transaction', changed);
      globalThis.removeEventListener('scroll', moved, true);
      globalThis.removeEventListener('resize', moved);
    };
  }, [editor]);
  const edit = (link: LinkSpan) => {
    setEditing(link);
    setValue(link.href);
    setBad(false);
  };
  useEffect(() => {
    if (!editRequest) return;
    onEditRequested();
    if (caret) edit(caret);
  }, [editRequest]);
  const link = editing ?? hover ?? caret;
  if (!link || link.to > editor.state.doc.content.size) return null;
  const done = () => {
    setEditing(null);
    setHover(null);
    editor.view.focus();
  };
  const apply = (input: string) => {
    const tr = editLinkTr(editor.state, link, input);
    if (!tr) return setBad(true);
    editor.view.dispatch(tr);
    done();
  };
  const copy = () => void navigator.clipboard.writeText(link.href).then(() => toast(t('tasks.link.copiedToast'), false, 'success'), () => toast(t('tasks.link.copyFailed'), false, 'error'));
  const start = editor.view.coordsAtPos(link.from);
  const style = { left: Math.max(8, Math.min(start.left, globalThis.innerWidth - (editing ? 336 : 360))), top: Math.min(start.bottom + 6, globalThis.innerHeight - 44) };
  return createPortal(
    <div className="docs-bubble docs-linkcard" role="dialog" aria-label={t('tasks.link.label')} style={style} onMouseEnter={keep} onMouseLeave={editing ? undefined : leave} onMouseDown={(e) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); }}>
      {editing ? (
        <div className="docs-linkfield">
          {linkIcon}
          <input
            autoFocus
            aria-label={t('tasks.link.label')}
            placeholder={t('tasks.link.hint')}
            value={value}
            className={bad ? 'bad' : ''}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              setValue(e.target.value);
              setBad(false);
            }}
            onBlur={() => setEditing(null)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') {
                e.preventDefault();
                apply(value);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                done();
              }
            }}
          />
        </div>
      ) : (
        <div>
          <a className="docs-linkcard-url" href={link.href} title={link.href} onClick={(e) => { e.preventDefault(); window.open(link.href, '_blank', 'noopener'); }}>
            {linkIcon}
            <span>{link.href.replace(/^(https?:\/\/|mailto:)/i, '')}</span>
          </a>
          <span className="docs-bubble-sep" />
          <button aria-label={t('tasks.link.copy')} title={t('tasks.link.copy')} onClick={copy}>{I.copy}</button>
          {editor.isEditable ? (
            <>
              <button aria-label={t('tasks.link.edit')} title={t('tasks.link.editKey', { key: keyText('⌘K') })} onClick={() => edit(link)}>{I.pencil}</button>
              <button aria-label={t('tasks.link.remove')} title={t('tasks.link.remove')} onClick={() => apply('')}>{unlinkIcon}</button>
            </>
          ) : null}
        </div>
      )}
    </div>,
    document.body,
  );
}

/** `linkOpen` and `setLinkOpen` let ⌘K open the link field from the editor's keymap (on a selection here, on a caret in a link in the link card); `onCreateTask` adds Create task for the selection. */
export function FormatBubble({ editor, linkOpen, setLinkOpen, onCreateTask }: { editor: Editor; linkOpen: boolean; setLinkOpen: (open: boolean) => void; onCreateTask?: () => void }): ReactElement {
  const t = useT();
  const f = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), strike: e.isActive('strike'), code: e.isActive('code'), link: e.isActive('link'), href: (e.getAttributes('link').href as string | undefined) ?? '' }),
  });
  const [value, setValue] = useState(''), [bad, setBad] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!linkOpen || editor.state.selection.empty) return;
    setValue(f.href);
    setBad(false);
    let tries = 0, timer: ReturnType<typeof setTimeout>;
    const focus = () => {
      const el = input.current;
      if (el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden') {
        el.focus();
        return el.select();
      }
      if (tries++ < 40) timer = setTimeout(focus, 25);
    };
    focus();
    return () => clearTimeout(timer);
  }, [linkOpen]);
  const close = () => {
    setLinkOpen(false);
    editor.commands.focus();
  };
  const apply = () => {
    if (!value.trim()) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return setLinkOpen(false);
    }
    const href = linkHref(value);
    if (!href) return setBad(true);
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    setLinkOpen(false);
  };
  const mark = (on: boolean, label: string, keys: string, run: () => void, face: ReactElement) => (
    <button title={`${label}${keys ? ` (${keyText(keys)})` : ''}`} aria-label={label} aria-pressed={on} onClick={run}>
      {face}
    </button>
  );
  return (
    <>
      <LinkCard editor={editor} editRequest={linkOpen && editor.state.selection.empty} onEditRequested={() => setLinkOpen(false)} />
      <BubbleMenu
        editor={editor}
        className="docs-bubble"
        options={{ placement: 'top', offset: 8, onHide: () => setLinkOpen(false) }}
        shouldShow={({ editor: e, state }) => e.isEditable && !state.selection.empty && !(state.selection instanceof NodeSelection)}
      >
        {linkOpen ? (
          <div className="docs-linkfield" onMouseDown={(e) => e.stopPropagation()}>
            {linkIcon}
            <input
              ref={input}
              aria-label={t('tasks.link.label')}
              placeholder={t('tasks.link.hint')}
              value={value}
              className={bad ? 'bad' : ''}
              onChange={(e) => {
                setValue(e.target.value);
                setBad(false);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  apply();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  close();
                }
              }}
            />
            {f.link ? (
              <button aria-label={t('tasks.link.remove')} title={t('tasks.link.remove')} onMouseDown={(e) => e.preventDefault()} onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setLinkOpen(false); }}>
                {I.x}
              </button>
            ) : null}
          </div>
        ) : (
          <div role="toolbar" aria-label={t('tasks.format.toolbar')} onMouseDown={(e) => e.preventDefault()}>
            {mark(f.bold, t('tasks.format.bold'), '⌘B', () => editor.chain().focus().toggleBold().run(), <b>B</b>)}
            {mark(f.italic, t('tasks.format.italic'), '⌘I', () => editor.chain().focus().toggleItalic().run(), <i>I</i>)}
            {mark(f.underline, t('tasks.format.underline'), '⌘U', () => editor.chain().focus().toggleUnderline().run(), <u>U</u>)}
            {mark(f.strike, t('tasks.format.strike'), '⌘⇧S', () => editor.chain().focus().toggleStrike().run(), <s>S</s>)}
            {mark(f.code, t('tasks.format.code'), '⌘E', () => editor.chain().focus().toggleCode().run(), <span className="docs-code-icon">&lt;/&gt;</span>)}
            <span className="docs-bubble-sep" />
            {mark(f.link, f.link ? t('tasks.link.edit') : t('tasks.link.label'), '⌘K', () => setLinkOpen(true), linkIcon)}
            {onCreateTask ? (
            <>
                <span className="docs-bubble-sep" />
                <button className="docs-bubble-task" title={t('tasks.format.taskHint')} onClick={onCreateTask}>
                  {taskIcon}
                  <span>{t('tasks.format.task')}</span>
                </button>
            </>
            ) : null}
          </div>
        )}
      </BubbleMenu>
    </>
  );
}

export function SlashMenu({ editor, slash }: { editor: Editor; slash: SlashState }): ReactElement {
  const t = useT();
  return createPortal(
    <div
      className="docs-slash"
      role="listbox"
      aria-label={t('tasks.format.insert')}
      style={{
        left: Math.max(8, Math.min(slash.rect?.left ?? 0, globalThis.innerWidth - 248)),
        top: Math.max(8, Math.min((slash.rect?.bottom ?? 0) + 6, globalThis.innerHeight - Math.min(360, Math.max(1, slash.items.length) * 32 + 12) - 8)),
      }}
    >
      {!slash.items.length ? (
        <div className="docs-slash-empty">{t('tasks.format.noResults')}</div>
      ) : (
        slash.items.map((item, index) => (
          <button
            key={item.id}
            role="option"
            aria-selected={slash.selected === index}
            ref={(node) => {
              if (slash.selected === index) node?.scrollIntoView({ block: 'nearest' });
            }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => selectBlock(editor, item, slash.range)}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={item.icon} />
            </svg>
            <span>{blockLabel(item.id, item.label)}</span>
            {item.shortcut && <kbd>{keyText(item.shortcut)}</kbd>}
          </button>
        ))
      )}
    </div>,
    globalThis.document.body,
  );
}

/** The "@" picker: open tasks matching what's typed after the @, then Create task. */
export function MentionMenu({ editor, mention }: { editor: Editor; mention: MentionState }): ReactElement | null {
  const t = useT();
  if (!mention.items.length) return null;
  return createPortal(
    <div
      className="docs-slash docs-mention"
      role="listbox"
      aria-label={t('tasks.format.mention')}
      style={{
        left: Math.max(8, Math.min(mention.rect?.left ?? 0, globalThis.innerWidth - 328)),
        top: Math.max(8, Math.min((mention.rect?.bottom ?? 0) + 6, globalThis.innerHeight - Math.min(360, mention.items.length * 32 + 16) - 8)),
      }}
    >
      {mention.items.map((item, index) => (
        <button
          key={item.kind === 'task' ? item.task.id : 'create'}
          role="option"
          aria-selected={mention.selected === index}
          className={item.kind === 'create' && index ? 'docs-mention-create' : undefined}
          ref={(node) => {
            if (mention.selected === index) node?.scrollIntoView({ block: 'nearest' });
          }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => pickMention(editor, item, mention.range, taskMentions)}
        >
          {item.kind === 'task' ? (
            <>
              <StatusIcon s={item.task.status} />
              <span className="docs-mention-id">{idOf(item.task)}</span>
              <span className="docs-mention-title">{item.task.title}</span>
            </>
          ) : (
            <>
              {I.plus}
              <span className="docs-mention-title">{t('tasks.format.createNamed', { title: item.title })}</span>
            </>
          )}
        </button>
      ))}
    </div>,
    globalThis.document.body,
  );
}
