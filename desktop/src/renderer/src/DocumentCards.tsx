// The Docs home's paper cards: each card is its document shrunk down (title and first blocks, drawn with the
// editor's own .docs-prose styles at full size and scaled to the card), and sub-page cards inside the editor.
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { createContext, createElement, useContext, useSyncExternalStore, type CSSProperties, type ReactElement } from 'react';
import type { HeadBlock } from '../../shared/documentContent';
import { useHeads } from '../../shared/documentHeads';
import { since } from '../../shared/documentDates';
import { folderColour } from '../../shared/documentGrid';
import type { DocumentsSource } from './documentsData';
import { useT } from '../../shared/i18n/react';

const pageIcon = <svg className="pl-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true"><path d="M4 1.75h5l3 3v9.5H4zM9 1.75v3h3M6 8.5h4M6 11h4" /></svg>;

/** A document as a sheet of paper: its title and first blocks, or its preview line until those have loaded. */
export function Paper({ title, head, preview }: { title: string; head?: HeadBlock[]; preview?: string }): ReactElement {
  const t = useT();
  const blocks: HeadBlock[] = head ?? (preview ? [{ kind: 'paragraph', text: preview }] : []);
  const out: ReactElement[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i], key = String(i);
    if (block.kind === 'bullet' || block.kind === 'ordered' || block.kind === 'task') {
      const run: HeadBlock[] = [];
      while (blocks[i]?.kind === block.kind) run.push(blocks[i++]);
      i--;
      if (block.kind === 'task') out.push(<ul key={key} data-type="taskList">{run.map((item, j) => <li key={j} data-checked={item.checked ? 'true' : 'false'}><label><input type="checkbox" checked={!!item.checked} readOnly /></label><div><p>{item.text}</p></div></li>)}</ul>);
      else out.push(createElement(block.kind === 'ordered' ? 'ol' : 'ul', { key }, run.map((item, j) => <li key={j}><p>{item.text}</p></li>)));
      continue;
    }
    switch (block.kind) {
      case 'heading': out.push(createElement(`h${block.level ?? 1}`, { key }, block.text)); break;
      case 'paragraph': out.push(<p key={key}>{block.text}</p>); break;
      case 'quote': out.push(<blockquote key={key}><p>{block.text}</p></blockquote>); break;
      case 'code': out.push(<pre key={key}><code>{block.text}</code></pre>); break;
      case 'divider': out.push(<hr key={key} />); break;
      case 'image': out.push(<img key={key} src={block.src} alt="" loading="lazy" decoding="async" draggable={false} />); break;
      case 'file': out.push(<div key={key} className="doc-file"><span className="doc-file-kind">{/\.pdf$/i.test(block.text ?? '') ? 'PDF' : (block.text?.split('.').pop() ?? '').toUpperCase().slice(0, 4) || 'FILE'}</span><span className="doc-file-text"><span className="doc-file-name">{block.text}</span></span></div>); break;
      case 'table': out.push(<table key={key}><tbody><tr>{(block.text ?? '').split(' | ').map((cell, j) => <th key={j}>{cell}</th>)}</tr></tbody></table>); break;
      case 'page': out.push(<div key={key} className="page-link">{pageIcon}<span className="pl-title">{block.text || t('docs.untitled')}</span></div>); break;
    }
  }
  return <div className="docs-paper" inert><div className="docs-paper-in"><div className="docs-paper-title">{title}</div><div className="docs-prose">{out}</div></div></div>;
}

/** What a sub-page card inside the editor reads its page from, and how it opens it. */
export const SubPages = createContext<{ source: DocumentsSource; now: number; open: (id: string) => void } | null>(null);

/** A sub-page in its parent document: a small sheet of the page, its title, and when it was edited. Clicking opens it. */
export function SubPageCard({ node, selected }: NodeViewProps): ReactElement {
  const pages = useContext(SubPages)!;
  const t = useT();
  const snapshot = useSyncExternalStore(pages.source.subscribe, pages.source.snapshot);
  const id = node.attrs.docId as string, page = snapshot.documents.find((d) => d._id === id);
  const headOf = useHeads(pages.source, page ? [page] : []);
  const title = page ? page.title : snapshot.ready ? t('docs.deletedPage') : (node.attrs.title as string | null) || t('docs.untitled');
  return <NodeViewWrapper className={`docs-subpage${selected ? ' on' : ''}${page || !snapshot.ready ? '' : ' gone'}`} data-type="page-link" onClick={() => { if (page) pages.open(id); }}>
    <Paper title={title} head={page && headOf(id)} preview={page?.preview} />
    <span className="docs-subpage-t">{pageIcon}<span>{title}</span></span>
    {page && <span className="docs-subpage-meta">{page.folderId && <i style={{ '--c': folderColour(page.folderId) } as CSSProperties} />}{t('docs.pageEdited', { when: since(page.updatedAt, pages.now) })}</span>}
  </NodeViewWrapper>;
}
