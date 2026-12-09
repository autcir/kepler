import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import { history, undo } from '@tiptap/pm/history';
import { EditorState } from '@tiptap/pm/state';
import { TextSelection } from '@tiptap/pm/state';
import { BLOCK_COMMANDS, documentExtensions, editLinkTr, pageLinkTitle, linkAt, linkHref, matchingCommands, versionTr } from './documentEditor';
import { documentHead, documentPreview, documentSnippet, documentText, documentTitle, EMPTY_DOCUMENT, MAX_DOCUMENT_LENGTH, mentionItems, parseDocument, type MentionTask } from '../../shared/documentContent';

describe('document content', () => {
  it('accepts the supported rich text blocks and marks', () => {
    const content = { type: 'doc', content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'A plan' }] },
      { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Ship', marks: [{ type: 'bold' }] }] }] }] },
      { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A thought' }] }] },
      { type: 'codeBlock', content: [{ type: 'text', text: 'const x = 1;' }] },
    ] };
    expect(parseDocument(JSON.stringify(content))).toEqual(content);
    expect(parseDocument(EMPTY_DOCUMENT).type).toBe('doc');
  });

  it('rejects invalid JSON, unknown nodes and marks, invalid headings and oversized content', () => {
    for (const content of ['no', '{}', '{"type":"doc","content":[]}', '{"type":"doc","content":[{"type":"script"}]}', '{"type":"doc","content":[{"type":"heading","attrs":{"level":6}}]}', '{"type":"doc","content":[{"type":"text","text":"x","marks":[{"type":"malicious"}]}]}']) expect(() => parseDocument(content)).toThrow('Invalid document content');
    expect(() => parseDocument(' '.repeat(MAX_DOCUMENT_LENGTH + 1))).toThrow('too large');
  });

  it('accepts task chips inline in paragraphs and headings, and rejects them anywhere else or without a task id', () => {
    const chip = { type: 'taskMention', attrs: { taskId: 'k57abc_9-x' } };
    const content = { type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'See ' }, chip, { type: 'text', text: ' next' }] },
      { type: 'heading', attrs: { level: 1 }, content: [chip] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [chip] }] }] },
    ] };
    expect(parseDocument(JSON.stringify(content))).toEqual(content);
    const doc = (...nodes: unknown[]) => JSON.stringify({ type: 'doc', content: nodes });
    const para = (node: unknown) => ({ type: 'paragraph', content: [node] });
    for (const bad of [
      doc(chip),
      doc(para({ type: 'taskMention' })),
      doc(para({ type: 'taskMention', attrs: { taskId: '' } })),
      doc(para({ type: 'taskMention', attrs: { taskId: 12 } })),
      doc(para({ type: 'taskMention', attrs: { taskId: '<img src=x>' } })),
      doc(para({ ...chip, content: [{ type: 'text', text: 'x' }] })),
      doc({ type: 'codeBlock', content: [chip] }),
    ]) expect(() => parseDocument(bad)).toThrow('Invalid document content');
  });

  it('accepts sub-page cards as blocks with a document id, and rejects them inline or without one', () => {
    const card = { type: 'pageLink', attrs: { docId: 'k57abc_9-x', title: 'Packing list' } };
    const content = { type: 'doc', content: [card, { type: 'pageLink', attrs: { docId: 'k57abc', title: null } }] };
    expect(parseDocument(JSON.stringify(content))).toEqual(content);
    const doc = (...nodes: unknown[]) => JSON.stringify({ type: 'doc', content: nodes });
    for (const bad of [
      doc({ type: 'paragraph', content: [card] }),
      doc({ type: 'pageLink' }),
      doc({ type: 'pageLink', attrs: { docId: '' } }),
      doc({ type: 'pageLink', attrs: { docId: 'a b' } }),
      doc({ type: 'pageLink', attrs: { docId: 'k57', title: 'x'.repeat(201) } }),
      doc({ ...card, content: [{ type: 'text', text: 'x' }] }),
    ]) expect(() => parseDocument(bad)).toThrow('Invalid document content');
  });

  it('normalizes blank titles and enforces a title length limit', () => {
    expect(documentTitle('  ')).toBe('Untitled');
    expect(documentTitle('  A plan  ')).toBe('A plan');
    expect(() => documentTitle('x'.repeat(201))).toThrow('200');
  });
});

describe('slash commands', () => {
  it('exposes all required block types with unique ids', () => {
    expect(BLOCK_COMMANDS.map((item) => item.id)).toEqual(['text', 'heading1', 'heading2', 'heading3', 'bullet', 'ordered', 'task', 'quote', 'code', 'image', 'file', 'page', 'divider', 'table', 'rowBelow', 'columnRight', 'headerRow', 'deleteRow', 'deleteColumn', 'deleteTable']);
    expect(new Set(BLOCK_COMMANDS.map((item) => item.id)).size).toBe(BLOCK_COMMANDS.length);
  });

  it('pairs every block with an icon and its markdown shortcut', () => {
    expect(BLOCK_COMMANDS.map((item) => item.shortcut)).toEqual(['', '#', '##', '###', '-', '1.', '[]', '>', '```', '', '', '', '---', '', '', '', '', '', '', '']);
    for (const item of BLOCK_COMMANDS) expect(item.icon).toMatch(/^M[\d.]/);
  });

  it('filters labels and keywords case-insensitively', () => {
    expect(matchingCommands('')).toHaveLength(14);
    expect(matchingCommands('sub-page').map((item) => item.id)).toEqual(['page']);
    expect(matchingCommands('pdf').map((item) => item.id)).toEqual(['file']);
    expect(matchingCommands('table').map((item) => item.id)).toEqual(['table']);
    expect(matchingCommands('', true).slice(0, 6).map((item) => item.id)).toEqual(['rowBelow', 'columnRight', 'headerRow', 'deleteRow', 'deleteColumn', 'deleteTable']);
    expect(matchingCommands('', true).some((item) => item.id === 'table')).toBe(false);
    expect(matchingCommands('HEADING 2').map((item) => item.id)).toEqual(['heading2']);
    expect(matchingCommands('todo').map((item) => item.id)).toEqual(['task']);
    expect(matchingCommands('unknown')).toHaveLength(0);
  });
});

describe('task mentions', () => {
  const tasks: MentionTask[] = [
    { id: 'a', num: 3, title: 'Ship the launch deck', status: 'todo' },
    { id: 'b', num: 12, title: 'Review deck copy', status: 'progress' },
    { id: 'c', num: 120, title: 'Book venue', status: 'review' },
    { id: 'd', num: 7, title: 'Old deck', status: 'done' },
    { id: 'e', num: 8, title: 'Dropped deck', status: 'canceled' },
  ];
  const ids = (query: string) => mentionItems(tasks, query).map((item) => (item.kind === 'task' ? item.task.id : `+${item.title}`));
  it('lists open tasks newest first, matching every word of the title or the ID, then offers to create one', () => {
    expect(ids('')).toEqual(['c', 'b', 'a']);
    expect(ids('deck')).toEqual(['b', 'a', '+deck']);
    expect(ids('LAUNCH  ship')).toEqual(['a', '+LAUNCH ship']);
    expect(ids('yj-12')).toEqual(['b', 'c', '+yj-12']);
    expect(ids('12')).toEqual(['b', 'c', '+12']);
    expect(ids('nothing here')).toEqual(['+nothing here']);
  });
  it('gives up on a query too long to be a title, and caps the list', () => {
    expect(mentionItems(tasks, 'x'.repeat(81))).toEqual([]);
    expect(mentionItems(tasks, 'e', 1)).toHaveLength(2);
  });
});

describe('links', () => {
  it('accepts web and mail links, adding https to bare domains', () => {
    expect(linkHref('figma.com/file/abc')).toBe('https://figma.com/file/abc');
    expect(linkHref(' https://example.com ')).toBe('https://example.com');
    expect(linkHref('mailto:mara@example.com')).toBe('mailto:mara@example.com');
    expect(linkHref('localhost:5174/')).toBe('http://localhost:5174/');
    expect(linkHref('not a link')).toBeNull();
    expect(linkHref('javascript:alert(1)')).toBeNull();
  });
});

describe('link card', () => {
  const schema = getSchema(documentExtensions(() => undefined));
  const link = (href: string) => [{ type: 'link', attrs: { href } }];
  const doc = schema.nodeFromJSON({ type: 'doc', content: [{ type: 'paragraph', content: [
    { type: 'text', text: 'Please ' },
    { type: 'text', text: 'see', marks: link('https://slack.com/a') },
    { type: 'text', text: ' ' },
    { type: 'text', text: 'this one', marks: [...link('https://b.dev'), { type: 'bold' }] },
    { type: 'text', text: 'that', marks: link('https://b.dev') },
    { type: 'text', text: '.' },
  ] }] });
  const state = () => EditorState.create({ schema, doc, plugins: [history()] });
  const apply = (s: EditorState, tr: ReturnType<typeof editLinkTr>) => { expect(tr).not.toBeNull(); return s.apply(tr!); };
  const paragraph = (s: EditorState) => s.doc.firstChild!.toJSON().content;

  it('finds the whole link from its start, its middle and its end, keeping neighbouring links apart', () => {
    const s = state();
    expect(linkAt(s, 8)).toEqual({ from: 8, to: 11, href: 'https://slack.com/a' });
    expect(linkAt(s, 9)).toEqual({ from: 8, to: 11, href: 'https://slack.com/a' });
    expect(linkAt(s, 11)).toEqual({ from: 8, to: 11, href: 'https://slack.com/a' });
    expect(linkAt(s, 15)).toEqual({ from: 12, to: 24, href: 'https://b.dev' });
    expect(linkAt(s, 3)).toBeNull();
    expect(linkAt(s, 25)).toBeNull();
  });

  it('removes a link and keeps its text and other marks, and undo brings the link back', () => {
    const s = state();
    const unlinked = apply(s, editLinkTr(s, linkAt(s, 15)!, '  '));
    expect(unlinked.doc.textContent).toBe(s.doc.textContent);
    expect(linkAt(unlinked, 15)).toBeNull();
    expect(linkAt(unlinked, 9)?.href).toBe('https://slack.com/a');
    expect(paragraph(unlinked)[3]).toEqual({ type: 'text', text: 'this one', marks: [{ type: 'bold' }] });
    let back = unlinked;
    undo(back, (tr) => { back = back.apply(tr); });
    expect(back.doc.eq(s.doc)).toBe(true);
  });

  it('points a link somewhere else in one undo step, normalizing what was typed', () => {
    const s = state();
    const edited = apply(s, editLinkTr(s, linkAt(s, 9)!, 'yoji.dev/docs'));
    expect(linkAt(edited, 9)).toEqual({ from: 8, to: 11, href: 'https://yoji.dev/docs' });
    expect(edited.doc.textContent).toBe(s.doc.textContent);
    let back = edited;
    undo(back, (tr) => { back = back.apply(tr); });
    expect(back.doc.eq(s.doc)).toBe(true);
  });

  it('refuses a URL field that isn\'t a link', () => {
    const s = state();
    expect(editLinkTr(s, linkAt(s, 9)!, 'not a link')).toBeNull();
  });
});

describe('another device’s version in the open editor', () => {
  const schema = getSchema(documentExtensions(() => undefined));
  const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const doc = (...texts: string[]) => ({ type: 'doc', content: texts.map(para) });
  const start = () => EditorState.create({ schema, doc: schema.nodeFromJSON(doc('alpha', 'beta', 'gamma')), plugins: [history()] });

  it('changes only what differs, so the caret stays in its paragraph', () => {
    let state = start();
    const inBeta = state.doc.child(0).nodeSize + 3;
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, inBeta)));
    state = state.apply(versionTr(state, doc('alpha', 'beta', 'gamma from the phone'))!);
    expect(state.doc.textBetween(0, state.doc.content.size, '|')).toBe('alpha|beta|gamma from the phone');
    expect(state.selection.from).toBe(inBeta);
  });

  it('isn’t undoable here: ⌘Z takes back what was typed, not the other device’s edit', () => {
    let state = start();
    state = state.apply(state.tr.insertText('!', 6));
    state = state.apply(versionTr(state, { type: 'doc', content: [para('alpha!'), para('beta'), para('gamma from the phone')] })!);
    undo(state, (tr) => { state = state.apply(tr); });
    expect(state.doc.textBetween(0, state.doc.content.size, '|')).toBe('alpha|beta|gamma from the phone');
  });

  it('does nothing when the versions match', () => {
    expect(versionTr(start(), doc('alpha', 'beta', 'gamma'))).toBeNull();
  });
});

describe('a document’s text for the list and search', () => {
  const content = JSON.stringify({ type: 'doc', content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Trip' }] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Book the ' }, { type: 'text', text: 'ryokan', marks: [{ type: 'bold' }] }] }] }] },
    { type: 'image', attrs: { src: 'https://x.test/a.png' } },
    { type: 'paragraph', content: [{ type: 'text', text: 'Line one' }, { type: 'hardBreak' }, { type: 'text', text: 'line two' }] },
  ] });

  it('reads the words in order with one space between blocks, and nothing for images', () => {
    expect(documentText(content)).toBe('Trip Book the ryokan Line one line two');
  });

  it('previews the start of the text, at most 160 characters', () => {
    expect(documentPreview(content)).toBe('Trip Book the ryokan Line one line two');
    const long = JSON.stringify({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'word '.repeat(100) }] }] });
    expect(documentPreview(long).length).toBe(160);
    expect(documentPreview('not json')).toBe('');
  });

  it('shows the words around the first match, with ellipses where it cuts', () => {
    const text = 'a '.repeat(60) + 'the ryokan in Kyoto before March ' + 'b '.repeat(80);
    const snippet = documentSnippet(text, ['kyoto']);
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
    expect(snippet).toContain('ryokan in Kyoto before March');
    expect(documentSnippet('short text', ['nothing'])).toBe('short text');
  });
});

describe('sub-page cards in the editor', () => {
  const schema = getSchema(documentExtensions(() => undefined));
  const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'See' }] }, { type: 'pageLink', attrs: { docId: 'k57abc', title: 'Packing list' } }] };

  it('keeps the card through the editor unchanged, so saving never drops it', () => {
    const doc = schema.nodeFromJSON(content);
    expect(doc.toJSON()).toEqual(content);
    expect(parseDocument(JSON.stringify(doc.toJSON()))).toEqual(content);
  });

  it('shows the page’s own title, the saved one before the list loads, and Deleted page once it’s gone', () => {
    const pages = (list: { _id: string; title: string }[] | null) => ({ list: () => list, subscribe: () => () => {}, open: () => {} });
    expect(pageLinkTitle(pages([{ _id: 'k57abc', title: 'Packing (renamed)' }]), 'k57abc', 'Packing list')).toBe('Packing (renamed)');
    expect(pageLinkTitle(pages(null), 'k57abc', 'Packing list')).toBe('Packing list');
    expect(pageLinkTitle(undefined, 'k57abc', null)).toBe('Untitled');
    expect(pageLinkTitle(pages([]), 'k57abc', 'Packing list')).toBe('Deleted page');
  });
});

describe('a document’s first blocks for its card', () => {
  const text = (value: string) => ({ type: 'text', text: value });
  const para = (value?: string) => ({ type: 'paragraph', ...(value ? { content: [text(value)] } : {}) });
  const item = (type: string, value: string, attrs?: object, nested?: object) => ({ type, ...(attrs ? { attrs } : {}), content: [para(value), ...(nested ? [nested] : [])] });
  const doc = (...blocks: object[]) => JSON.stringify({ type: 'doc', content: blocks });

  it('keeps each kind of block with what its card needs, one block per list item', () => {
    expect(documentHead(doc(
      { type: 'heading', attrs: { level: 1 }, content: [text('Trip')] },
      para(),
      { type: 'taskList', content: [item('taskItem', 'Book the ryokan', { checked: true }), item('taskItem', '', { checked: false })] },
      { type: 'bulletList', content: [item('listItem', 'Passport', undefined, { type: 'orderedList', content: [item('listItem', 'Renew')] })] },
      { type: 'image', attrs: { src: 'https://x.test/a.png' } },
      { type: 'image', attrs: { src: 'https://x.test/b.png' } },
      { type: 'codeBlock', content: [text('a = 1\nb = 2')] },
    ))).toEqual([
      { kind: 'heading', level: 1, text: 'Trip' },
      { kind: 'task', text: 'Book the ryokan', checked: true },
      { kind: 'task', text: '', checked: false },
      { kind: 'bullet', text: 'Passport' },
      { kind: 'ordered', text: 'Renew' },
      { kind: 'image', src: 'https://x.test/a.png' },
      { kind: 'code', text: 'a = 1\nb = 2' },
    ]);
    expect(documentHead(doc(
      { type: 'blockquote', content: [para('A'), para('thought')] },
      { type: 'horizontalRule' },
      { type: 'fileAttachment', attrs: { src: 'https://x.test/f.pdf', name: 'Plan.pdf', size: 10 } },
      { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [para('Day')] }, { type: 'tableHeader', content: [para('City')] }] }] },
      { type: 'pageLink', attrs: { docId: 'k57abc', title: 'Packing list' } },
      { type: 'paragraph', content: [text('Line one'), { type: 'hardBreak' }, text('line two'), { type: 'taskMention', attrs: { taskId: 'k1' } }] },
    ))).toEqual([
      { kind: 'quote', text: 'A thought' },
      { kind: 'divider' },
      { kind: 'file', text: 'Plan.pdf' },
      { kind: 'table', text: 'Day | City' },
      { kind: 'page', docId: 'k57abc', text: 'Packing list' },
      { kind: 'paragraph', text: 'Line one line two' },
    ]);
  });

  it('stops at 8 blocks and 480 characters, at most 120 a block', () => {
    expect(documentHead(doc(...Array.from({ length: 12 }, (_, i) => para(`Line ${i}`)))).length).toBe(8);
    const long = documentHead(doc(...Array.from({ length: 6 }, () => para('word '.repeat(60)))));
    expect(long.map((b) => b.text!.length)).toEqual([120, 120, 120, 120]);
    expect(documentHead('not json')).toEqual([]);
    expect(documentHead(doc(para()))).toEqual([]);
  });
});
