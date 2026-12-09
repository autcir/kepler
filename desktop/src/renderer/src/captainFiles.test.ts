import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SentFile } from '../../shared/captainMedia';

vi.mock('./integrationsData', () => ({ useIntegrations: () => ({ connections: [] }), useCaptain: () => ({}), openExternal: () => undefined, integrationError: String, relativeTime: () => '', chatTaskDraft: () => ({}) }));
const { ChatFiles } = await import('./Captains');
const { LightboxName } = await import('./Inbox');

const render = (files: SentFile[], start?: boolean) => renderToStaticMarkup(createElement(ChatFiles, { files, source: {} as never, captainId: 'cap', onShow: () => undefined, start }));

describe('files on a Captain reply', () => {
  it('draws mp3, m4a and wav as players, a video as a thumbnail with play, and a picture as a thumbnail', () => {
    const html = render(
      [
        { name: 'uk-bass-lush-master-v3.mp3', mediaType: 'audio/mpeg', fileId: 'a1' },
        { name: 'take.m4a', mediaType: 'audio/x-m4a', fileId: 'a2' },
        { name: 'stem.wav', mediaType: '', fileId: 'a3' },
        { name: 'sfx-preview-v4.mp4', mediaType: 'video/mp4', fileId: 'v1' },
        { name: 'shot.png', mediaType: 'image/png', fileId: 'p1' },
      ],
      true,
    );
    expect(html).toContain('class="ag-files start"');
    expect(html.match(/class="ibx-audio"/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Play uk-bass-lush-master-v3.mp3"');
    expect(html).toContain('aria-label="Seek stem.wav"');
    expect(html).toContain('aria-label="Play sfx-preview-v4.mp4"');
    expect(html).toContain('aria-label="View shot.png"');
  });

  it('plays your own audio from this device while it still has the file', () => {
    const html = render([{ name: 'memo.m4a', mediaType: 'audio/mp4', preview: 'blob:memo' }]);
    expect(html).toContain('<audio src="blob:memo"');
  });

  it('shows another file as a chip', () => {
    const html = render([{ name: 'notes.pdf', mediaType: 'application/pdf', fileId: 'd1' }]);
    expect(html).toContain('notes.pdf');
    expect(html).not.toContain('ibx-audio');
  });

  it('names each thumbnail under it: the title its sender gave it, else its file name', () => {
    const html = render([
      { name: 'tabs-grouped.png', title: 'A+B: tabs plus grouped by project', mediaType: 'image/png', fileId: 'p1', preview: 'blob:a' },
      { name: 'IMG_4821.png', mediaType: 'image/png', fileId: 'p2', preview: 'blob:b' },
      { name: 'clip.mp4', title: '  ', mediaType: 'video/mp4', fileId: 'v1', preview: 'blob:c' },
    ]);
    expect(html.match(/<span class="ag-pic-name"[^>]*>([^<]*)<\/span>/g)?.map((s) => s.replace(/<[^>]+>/g, ''))).toEqual(['A+B: tabs plus grouped by project', 'IMG_4821.png', 'clip.mp4']);
    expect(html).toContain('aria-label="View A+B: tabs plus grouped by project"');
    expect(html).toContain('title="A+B: tabs plus grouped by project\ntabs-grouped.png"');
    expect(html).toContain('title="IMG_4821.png"');
  });

  it('keeps a thumbnail’s name to one line as wide as the thumbnail, cut with an ellipsis', () => {
    const css = readFileSync(new URL('./uploads.css', import.meta.url), 'utf8');
    const rule = (sel: string) => css.match(new RegExp(`(?:^|\\n)${sel.replace('.', '\\.')}\\{([^}]*)\\}`))?.[1] ?? '';
    expect(rule('.ag-file-pic')).toContain('width:56px');
    expect(rule('.ag-pic')).toContain('width:56px');
    expect(rule('.ag-pic-name')).toMatch(/white-space:nowrap.*overflow:hidden.*text-overflow:ellipsis/);
  });
});

describe('the lightbox’s name bar', () => {
  const bar = (m: { title?: string; caption?: string; name?: string }) => renderToStaticMarkup(createElement(LightboxName, { media: m }));

  it('shows the full title with the file name under it when they differ', () => {
    expect(bar({ title: 'A+B: tabs plus grouped by project', name: 'tabs-grouped.png' })).toBe('<div class="lbx-name" dir="auto"><p class="lbx-title">A+B: tabs plus grouped by project</p><p class="lbx-file">tabs-grouped.png</p></div>');
  });

  it('shows the file name alone when there is no title, and once when the title is the file name', () => {
    expect(bar({ name: 'IMG_4821.png' })).toBe('<div class="lbx-name" dir="auto"><p class="lbx-title">IMG_4821.png</p></div>');
    expect(bar({ title: 'IMG_4821.png', name: 'IMG_4821.png' })).not.toContain('lbx-file');
  });

  it('shows a decision card picture’s caption, and nothing for a picture with no name at all', () => {
    expect(bar({ caption: 'Option A · Centered card' })).toContain('<p class="lbx-title">Option A · Centered card</p>');
    expect(bar({})).toBe('');
  });

  it('is frosted glass, legible over light and dark pictures', () => {
    const css = readFileSync(new URL('./Inbox.css', import.meta.url), 'utf8');
    const rule = css.match(/\.lbx-name\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toContain('backdrop-filter:blur(');
    expect(rule).toContain('bottom:20px');
    expect(rule).toMatch(/background:rgb\(22 22 24 \/ \.6\d\)/);
    expect(rule).toContain('color:#fff');
  });
});
