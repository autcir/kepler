import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Markdown } from './Markdown';

vi.mock('./integrationsData', () => ({ openExternal: () => undefined }));

describe('Markdown images', () => {
  it('shows a Captain file ref as its caption, never the raw ![…](file_…)', () => {
    const html = renderToStaticMarkup(createElement(Markdown, { text: 'Rendered in a browser.\n\n![Waiting line above the composer](file_00000000000000000000FAKE01)' }));
    expect(html).toContain('<em class="md-caption">Waiting line above the composer</em>');
    expect(html).not.toContain('file_');
    expect(html).not.toContain('![');
  });

  it('drops a file ref with no caption and links a web image by its caption', () => {
    expect(renderToStaticMarkup(createElement(Markdown, { text: 'a ![](file_X) b' }))).toBe('<div class="md "><p dir="auto">a  b</p></div>');
    expect(renderToStaticMarkup(createElement(Markdown, { text: '![chart](https://x.dev/c.png)' }))).toContain('<a href="https://x.dev/c.png">chart</a>');
  });
});
