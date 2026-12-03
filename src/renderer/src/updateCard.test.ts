import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let ready = false;
vi.mock('./config', () => ({ useConfig: () => ({ updateReady: ready }) }));
vi.mock('./drafts', () => ({ drafts: { flush: vi.fn() }, draftSync: { flush: vi.fn() } }));
vi.mock('./platform', () => ({ bridge: { restartToUpdate: vi.fn() } }));
const { UpdateCard } = await import('./UpdateCard');

describe('update card', () => {
  it('shows nothing while the installed build is the running one', () => {
    ready = false;
    expect(renderToStaticMarkup(createElement(UpdateCard))).toBe('');
  });

  it('offers Restart to update and Not now once another build is installed', () => {
    ready = true;
    const html = renderToStaticMarkup(createElement(UpdateCard));
    expect(html).toContain('class="upd"');
    expect(html).toContain('<b>Update available</b>');
    expect(html).toContain('A new version of Kepler is ready.');
    expect(html).toContain('>Restart to update</button>');
    expect(html).toContain('aria-label="Dismiss update"');
    expect(html).toContain('>Not now</button>');
  });
});
