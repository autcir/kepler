import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasPreview, InboxItem } from '../../shared/integrations';
import { CanvasOutputs } from './Inbox';
import { CANVAS, CANVAS_NAME } from '../../shared/canvasAgent';

let preview: CanvasPreview = { url: 'https://signed.example/a.mp3', expiresAt: 1 };
vi.mock('./integrationsData', () => ({ useIntegrations: () => ({ connections: [] }) }));
vi.mock('../../shared/integrations', async (orig) => ({ ...(await orig<typeof import('../../shared/integrations')>()), useCanvasMedia: () => ({ media: [preview], retry: () => undefined }) }));

const item = { _id: 'i1', createdAt: 1, [CANVAS]: { outputs: [{ fileId: 'a'.repeat(64), kind: 'audio', name: 'score.mp3', durationSeconds: 95 }] } } as unknown as InboxItem;
const video = { _id: 'i2', createdAt: 1, [CANVAS]: { outputs: [{ fileId: 'b'.repeat(64), kind: 'video', name: 'study.mp4', width: 1920, height: 1080 }] } } as unknown as InboxItem;
const render = (it: InboxItem) => renderToStaticMarkup(createElement(CanvasOutputs, { item: it, source: {} as never, onShow: () => undefined }));

describe(`${CANVAS_NAME} audio`, () => {
  it('renders an audio output as a player with its name and duration', () => {
    preview = { url: 'https://signed.example/a.mp3', expiresAt: 1 };
    const html = render(item);
    expect(html).toContain('<audio src="https://signed.example/a.mp3"');
    expect(html).toContain('aria-label="Play score.mp3"');
    expect(html).toContain('score.mp3');
    expect(html).toContain('1:35');
  });
});

describe(`${CANVAS_NAME} previews`, () => {
  it(`shows a disabled placeholder while ${CANVAS_NAME} prepares the copy`, () => {
    preview = 'preparing';
    const html = render(video);
    expect(html).toContain('Preparing preview…');
    expect(html).toContain('disabled=""');
  });
  it('offers a retry once retries gave up, on video and audio alike', () => {
    preview = 'unavailable';
    const html = render(video);
    expect(html).toContain('Preview unavailable · Retry');
    expect(html).toContain('aria-label="Retry the preview of study.mp4"');
    expect(html).not.toContain('disabled=""');
    expect(render(item)).toContain('Preview unavailable · Retry');
  });
});
