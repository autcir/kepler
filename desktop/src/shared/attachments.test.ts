import { describe, expect, it } from 'vitest';
import { appendBlock, attachmentNode, MAX_FILE_BYTES, parseDocument } from './documentContent';

const src = 'https://example.convex.cloud/api/storage/abc';

describe('attachments in documents and descriptions', () => {
  it('embeds a picture as an image and anything else as a file card', () => {
    expect(attachmentNode(src, { name: 'IMG_0412.jpg', mime: 'image/jpeg', size: 1200 })).toEqual({ type: 'image', attrs: { src, alt: 'IMG_0412.jpg' } });
    expect(attachmentNode(src, { name: 'Q3 plan.pdf', mime: 'application/pdf', size: 482113 })).toEqual({ type: 'fileAttachment', attrs: { src, name: 'Q3 plan.pdf', size: 482113 } });
  });

  it('keeps a file card within what the document check allows', () => {
    const node = attachmentNode(src, { name: 'x'.repeat(400), mime: 'application/zip', size: null });
    expect(() => parseDocument(JSON.stringify({ type: 'doc', content: [node] }))).not.toThrow();
  });

  it('adds a late upload at the end, in place of a lone empty line', () => {
    const image = attachmentNode(src, { name: 'a.png', mime: 'image/png', size: 1 });
    const text = { type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] };
    expect(appendBlock({ type: 'doc', content: [text] }, image)).toEqual({ type: 'doc', content: [text, image] });
    expect(appendBlock({ type: 'doc', content: [{ type: 'paragraph' }] }, image)).toEqual({ type: 'doc', content: [image] });
    expect(() => parseDocument(JSON.stringify(appendBlock({ type: 'doc', content: [text] }, image)))).not.toThrow();
  });

  it('caps an attachment at 50 MB on both apps', () => {
    expect(MAX_FILE_BYTES).toBe(50 * 1024 * 1024);
  });
});
