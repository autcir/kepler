import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import { documentExtensions } from './documentEditor';
import { looksLikeMarkdown, markdownBlocks, type DocNode } from '../../shared/documentMarkdown';

const schema = getSchema(documentExtensions(() => undefined));
const blocks = (text: string) => {
  const content = markdownBlocks(text);
  schema.nodeFromJSON({ type: 'doc', content }).check();
  return content;
};
const kinds = (list: DocNode[]) => list.map((node) => node.type);

describe('pasting Markdown', () => {
  it('knows Markdown from ordinary text', () => {
    expect(looksLikeMarkdown('## Plan\n\n- one')).toBe(true);
    expect(looksLikeMarkdown('Write the **post** today')).toBe(true);
    expect(looksLikeMarkdown('see [the doc](https://x.test)')).toBe(true);
    expect(looksLikeMarkdown('Dinner at 7.\nBring wine, 2 bottles - red.')).toBe(false);
    expect(looksLikeMarkdown('#hashtag and a*b*c')).toBe(false);
  });

  it('turns a ChatGPT answer into the blocks it describes, each valid in a document', () => {
    const text = '## Launch checklist\n\nIntro line\n\n- Record the demo\n- Write the **post**\n\n1. Draft\n2. Review\n\n- [ ] Ship it\n- [x] Plan it\n\n> Keep it short\n\n---\n\n```bash\nnpm run build\n\nnpm test\n```\n\n| Name | Owner |\n| --- | --- |\n| Demo | Mara |\n\n#### Small heading';
    const out = blocks(text);
    expect(kinds(out)).toEqual(['heading', 'paragraph', 'bulletList', 'orderedList', 'taskList', 'blockquote', 'horizontalRule', 'codeBlock', 'table', 'heading']);
    expect(out[0].attrs).toEqual({ level: 2 });
    expect(out[9].attrs).toEqual({ level: 3 });
    expect(out[4].content!.map((item) => item.attrs!.checked)).toEqual([false, true]);
    expect(out[7]).toEqual({ type: 'codeBlock', attrs: { language: 'bash' }, content: [{ type: 'text', text: 'npm run build\n\nnpm test' }] });
    expect(out[8].content!.map((row) => kinds(row.content!))).toEqual([['tableHeader', 'tableHeader'], ['tableCell', 'tableCell']]);
  });

  it('keeps nesting, numbering and inline styles', () => {
    const [list] = blocks('3. Top\n   - nested **bold**\n   - and `code`\n4. Next');
    expect(list.attrs).toEqual({ start: 3 });
    expect(list.content!.length).toBe(2);
    const nested = list.content![0].content![1];
    expect(nested.type).toBe('bulletList');
    expect(nested.content![0].content![0].content).toEqual([{ type: 'text', text: 'nested ' }, { type: 'text', text: 'bold', marks: [{ type: 'bold' }] }]);
    const [p] = blocks('A [link](https://a.test), *em*, ~~gone~~ and https://b.test.');
    expect(p.content).toEqual([
      { type: 'text', text: 'A ' },
      { type: 'text', text: 'link', marks: [{ type: 'link', attrs: { href: 'https://a.test' } }] },
      { type: 'text', text: ', ' },
      { type: 'text', text: 'em', marks: [{ type: 'italic' }] },
      { type: 'text', text: ', ' },
      { type: 'text', text: 'gone', marks: [{ type: 'strike' }] },
      { type: 'text', text: ' and ' },
      { type: 'text', text: 'https://b.test', marks: [{ type: 'link', attrs: { href: 'https://b.test' } }] },
      { type: 'text', text: '.' },
    ]);
  });

  it('makes every other line its own paragraph and never drops text', () => {
    const out = blocks('first\nsecond\n\n\nthird [not a link](javascript:alert(1))');
    expect(kinds(out)).toEqual(['paragraph', 'paragraph', 'paragraph']);
    expect(out[2].content!.map((t) => t.text).join('')).toBe('third [not a link](javascript:alert(1))');
    expect(out[2].content!.some((t) => t.marks)).toBe(false);
  });
});
