// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Uploads } from './uploads';

const toast = vi.hoisted(() => vi.fn());
vi.mock('./store', async (original) => ({ ...(await original<typeof import('./store')>()), toast }));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const { UploadChips } = await import('./uploads');

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

function composer(): Uploads {
  const up: Uploads = {
    list: [
      { id: 'p', name: 'whiteboard.png', type: 'image/png', bytes: 182_000, progress: 1, fileId: 'f1' },
      { id: 'd', name: 'brief.pdf', type: 'application/pdf', bytes: 96_000, progress: 1, fileId: 'f2' },
      { id: 'v', name: 'walkthrough.mp4', type: 'video/mp4', bytes: 2_400_000, progress: 0.4 },
    ],
    previews: { p: 'blob:whiteboard', d: 'data:image/png;base64,AAAA', v: 'blob:walkthrough' },
    add: vi.fn(),
    remove: vi.fn(),
    retry: vi.fn(),
    set: vi.fn(),
  };
  root = createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root!.render(createElement(UploadChips, { up })));
  return up;
}

const button = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const lightbox = () => document.querySelector<HTMLElement>('.lbx');
const click = (el: HTMLElement) => act(() => el.click());

describe('composer attachment chips on the Mac', () => {
  it('opens a photo you attached in the lightbox, from its local preview', () => {
    composer();
    expect(lightbox()).toBeNull();
    click(button('View whiteboard.png'));
    expect(lightbox()?.querySelector('img.lbx-img')?.getAttribute('src')).toBe('blob:whiteboard');
    expect(lightbox()?.querySelector('.lbx-count')?.textContent).toBe('1 / 2');
  });

  it('opens a video at its own page, after the photos before it', () => {
    composer();
    click(button('View walkthrough.mp4'));
    expect(lightbox()?.querySelector('video.lbx-video')?.getAttribute('src')).toBe('blob:walkthrough');
    expect(lightbox()?.querySelector('.lbx-count')?.textContent).toBe('2 / 2');
  });

  it.each(['Enter', ' '])('opens the focused chip on %j, before the app-wide shortcuts see the key', (key) => {
    composer();
    const chip = button('View whiteboard.png');
    chip.focus();
    expect(document.activeElement).toBe(chip);
    const down = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    act(() => void chip.dispatchEvent(down));
    expect(down.defaultPrevented).toBe(true);
    expect(lightbox()?.querySelector('img.lbx-img')?.getAttribute('src')).toBe('blob:whiteboard');
  });

  it('removes with Enter on a focused × without opening the lightbox', () => {
    const up = composer();
    const x = button('Remove whiteboard.png');
    x.focus();
    act(() => void x.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
    expect(up.remove).toHaveBeenCalledWith('p');
    expect(lightbox()).toBeNull();
  });

  it('closes on Esc and gives focus back to the chip', () => {
    composer();
    const chip = button('View whiteboard.png');
    click(chip);
    expect(lightbox()).not.toBeNull();
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(lightbox()).toBeNull();
    expect(document.activeElement).toBe(chip);
  });

  it('has no Open original in the lightbox for a file only on this Mac', () => {
    composer();
    click(button('View whiteboard.png'));
    expect([...lightbox()!.querySelectorAll('button')].map((b) => b.textContent)).not.toContain('Open original');
  });

  it('removes a chip with × without opening the lightbox', () => {
    const up = composer();
    click(button('Remove whiteboard.png'));
    click(button('Remove walkthrough.mp4'));
    expect(up.remove).toHaveBeenNthCalledWith(1, 'p');
    expect(up.remove).toHaveBeenNthCalledWith(2, 'v');
    expect(lightbox()).toBeNull();
  });

  it('keeps opening any other file in its Mac app, not the lightbox', () => {
    const up = composer();
    click(button('Open brief.pdf'));
    expect(lightbox()).toBeNull();
    click(button('Remove brief.pdf'));
    expect(up.remove).toHaveBeenCalledWith('d');
    expect(lightbox()).toBeNull();
  });
});
