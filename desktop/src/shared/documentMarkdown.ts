// Markdown pasted as plain text (a ChatGPT answer, a README, notes from another app) as document blocks.

type Mark = { type: string; attrs?: Record<string, unknown> };
export type DocNode = { type: string; attrs?: Record<string, unknown>; content?: DocNode[]; text?: string; marks?: Mark[] };

const BLOCK = /^\s{0,3}(#{1,6}\s+\S|[-*+]\s+\S|\d{1,9}[.)]\s+\S|>|```|~~~|([-*_])(\s*\2){2,}\s*$)|^\s*\|.*\|\s*$/;
const INLINE = /\*\*\S(.*?\S)?\*\*|__\S(.*?\S)?__|~~\S(.*?\S)?~~|\[[^\]\n]+\]\([^)\s]+\)|`[^`\n]+`/;
const LIST = /^(\s*)([-*+]|\d{1,9}[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;
const SPAN = /`([^`]+)`|!?\[([^\]]+)\]\(([^)\s]+)\)|\*\*(\S(?:.*?\S)?)\*\*|__(\S(?:.*?\S)?)__|~~(\S(?:.*?\S)?)~~|\*(\S(?:[^*]*?\S)?)\*|(?<![\w])_(\S(?:[^_]*?\S)?)_(?![\w])|(https?:\/\/[^\s<>]*[^\s<>.,;:!?)\]'"])/;

/** Whether pasted text is written in Markdown: a heading, list, quote, fence, rule or table line, or bold, a link or code. */
export function looksLikeMarkdown(text: string): boolean {
  return text.split('\n').some((line) => BLOCK.test(line)) || INLINE.test(text);
}

const linkable = (url: string) => /^(https?:|mailto:)/i.test(url);

function inline(text: string, marks: Mark[] = []): DocNode[] {
  const out: DocNode[] = [];
  const plain = (value: string, with_: Mark[]) => { if (value) out.push(with_.length ? { type: 'text', text: value, marks: with_ } : { type: 'text', text: value }); };
  let rest = text;
  for (let m = SPAN.exec(rest); m; m = SPAN.exec(rest)) {
    plain(rest.slice(0, m.index), marks);
    const [whole, code, label, url, bold1, bold2, strike, italic1, italic2, bare] = m;
    if (code !== undefined) plain(code, [...marks, { type: 'code' }]);
    else if (label !== undefined && linkable(url!)) out.push(...inline(label, [...marks, { type: 'link', attrs: { href: url } }]));
    else if (label !== undefined) plain(whole, marks);
    else if (bold1 ?? bold2) out.push(...inline((bold1 ?? bold2)!, [...marks, { type: 'bold' }]));
    else if (strike !== undefined) out.push(...inline(strike, [...marks, { type: 'strike' }]));
    else if (italic1 ?? italic2) out.push(...inline((italic1 ?? italic2)!, [...marks, { type: 'italic' }]));
    else plain(bare!, [...marks, { type: 'link', attrs: { href: bare } }]);
    rest = rest.slice(m.index + whole.length);
  }
  plain(rest, marks);
  return out;
}

const paragraph = (text: string): DocNode => {
  const content = inline(text.trim());
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
};
const indentOf = (space: string) => space.replace(/\t/g, '    ').length;
const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());

function list(lines: string[], start: number, indent: number): [DocNode, number] {
  const first = LIST.exec(lines[start])!;
  const task = first[3] !== undefined, ordered = /\d/.test(first[2]);
  const items: DocNode[] = [];
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      let next = i + 1;
      while (next < lines.length && !lines[next].trim()) next++;
      const after = LIST.exec(lines[next] ?? '');
      if (!after || indentOf(after[1]) < indent) break;
      i = next;
      continue;
    }
    const m = LIST.exec(line);
    if (!m) {
      if (!items.length || indentOf(/^\s*/.exec(line)![0]) <= indent) break;
      items[items.length - 1].content!.push(paragraph(line));
      i++;
      continue;
    }
    const level = indentOf(m[1]);
    if (level < indent) break;
    if (level > indent && items.length) {
      const [child, next] = list(lines, i, level);
      items[items.length - 1].content!.push(child);
      i = next;
      continue;
    }
    if ((m[3] !== undefined) !== task || /\d/.test(m[2]) !== ordered) break;
    items.push(task ? { type: 'taskItem', attrs: { checked: m[3] !== ' ' }, content: [paragraph(m[4])] } : { type: 'listItem', content: [paragraph(m[4])] });
    i++;
  }
  const node: DocNode = { type: task ? 'taskList' : ordered ? 'orderedList' : 'bulletList', content: items };
  if (ordered && !task && parseInt(first[2], 10) !== 1) node.attrs = { start: parseInt(first[2], 10) };
  return [node, i];
}

/** Markdown as document blocks; every line outside a list, quote, table or code fence is its own paragraph, as with any pasted text. Headings past level 3 become level 3. */
export function markdownBlocks(text: string): DocNode[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: DocNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = /^\s{0,3}(```|~~~)\s*([\w+#.-]*)/.exec(line);
    if (fence) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].trimStart().startsWith(fence[1]); i++) body.push(lines[i]);
      i++;
      const code = body.join('\n');
      out.push({ type: 'codeBlock', attrs: { language: fence[2] || null }, ...(code ? { content: [{ type: 'text', text: code }] } : {}) });
      continue;
    }
    const heading = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const content = inline(heading[2]);
      out.push({ type: 'heading', attrs: { level: Math.min(heading[1].length, 3) }, ...(content.length ? { content } : {}) });
      i++;
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push({ type: 'horizontalRule' }); i++; continue; }
    if (/^\s{0,3}>/.test(line)) {
      const quoted: string[] = [];
      for (; i < lines.length && /^\s{0,3}>/.test(lines[i]); i++) quoted.push(lines[i].replace(/^\s{0,3}>\s?/, ''));
      const blocks = markdownBlocks(quoted.join('\n'));
      out.push({ type: 'blockquote', content: blocks.length ? blocks : [{ type: 'paragraph' }] });
      continue;
    }
    if (line.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
      const head = cells(line), width = head.length;
      const row = (values: string[], cell: string): DocNode => ({ type: 'tableRow', content: Array.from({ length: width }, (_, c) => ({ type: cell, content: [paragraph(values[c] ?? '')] })) });
      const rows = [row(head, 'tableHeader')];
      for (i += 2; i < lines.length && lines[i].includes('|') && lines[i].trim(); i++) rows.push(row(cells(lines[i]), 'tableCell'));
      out.push({ type: 'table', content: rows });
      continue;
    }
    const item = LIST.exec(line);
    if (item && indentOf(item[1]) < 4) {
      const [node, next] = list(lines, i, indentOf(item[1]));
      out.push(node);
      i = next;
      continue;
    }
    const image = /^\s*!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)\s*$/.exec(line);
    if (image) { out.push({ type: 'image', attrs: { src: image[2], alt: image[1] || null } }); i++; continue; }
    if (line.trim()) out.push(paragraph(line));
    i++;
  }
  return out;
}
