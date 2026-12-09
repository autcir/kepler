import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./integrationsData', () => ({ useIntegrations: () => ({ connections: [] }), useCaptain: () => ({}), openExternal: () => undefined, integrationError: String, relativeTime: () => '', chatTaskDraft: () => ({}) }));
const { AudioPlayer } = await import('./Inbox');

const render = (props: Parameters<typeof AudioPlayer>[0]) => renderToStaticMarkup(createElement(AudioPlayer, props));

describe('the audio player', () => {
  it('shows the time and the length over a seek bar that takes the keyboard, with its thumb', () => {
    const html = render({ name: 'aloft.mp3', duration: 133.6, url: 'https://signed.example/aloft.mp3' });
    expect(html).toContain('0:00 / 2:13');
    expect(html).toMatch(/class="ibx-seek"[^>]*role="slider"[^>]*tabindex="0"/);
    expect(html).toContain('aria-valuetext="0:00 of 2:13"');
    expect(html).toContain('class="ibx-seek-thumb" style="left:0%"');
    expect(html).toContain('preload="none"');
  });

  it('reads the length of a file that came without one, and has no seek until it knows it', () => {
    const html = render({ name: 'stem.wav', url: 'https://signed.example/stem.wav', link: async () => 'https://signed.example/stem.wav?v=2' });
    expect(html).toContain('preload="metadata"');
    expect(html).toContain('class="ibx-seek off"');
    expect(html).toContain('tabindex="-1"');
    expect(html).not.toContain('ibx-seek-thumb');
  });
});
