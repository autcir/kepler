import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CANVAS, CANVAS_NAME } from '../../shared/canvasAgent';

vi.hoisted(() => {
  const saved = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) } as Storage;
});
vi.mock('react', async (original) => {
  const react = await original<typeof import('react')>();
  return { ...react, useSyncExternalStore: (subscribe: () => () => void, get: () => unknown) => react.useSyncExternalStore(subscribe, get, get) };
});

const { ChatRow, SectionHead } = await import('./AgentsBeta');

const row = { on: false, tab: false, menu: false, now: 0, onPick: () => undefined, onMenu: () => undefined, line: 'Done' };
const chat = (props: { source: 'capy' | typeof CANVAS; title?: string; sub?: string; badge?: ReturnType<typeof createElement> }) =>
  renderToStaticMarkup(createElement(ChatRow, { ...row, id: 'k', title: 'Badge Explorations', at: 0, unread: false, ...props }));
const face = (html: string) => html.slice(html.indexOf('ag-av'), html.indexOf('ibx-rt'));

describe('agents panel: Chats rows', () => {
  it(`wears ${CANVAS_NAME}’s mark as the face of an ${CANVAS_NAME} chat, in place of the empty bubble`, () => {
    const html = chat({ source: CANVAS });
    expect(html).toContain(`ag-av agb-face ${CANVAS}`);
    expect(face(html)).toMatch(/<img[^>]+width="28"/);
    expect(html).not.toContain('agb-chat-face');
  });

  it('wears Capy’s mark on a quiet tile as the face of a Capy chat', () => {
    const html = chat({ source: 'capy' });
    expect(html).toContain('ag-av agb-face capy');
    expect(face(html)).toMatch(/<(img|svg|i|span)/);
  });

  it('keeps the chat’s state badge on its face', () => {
    expect(face(chat({ source: CANVAS, badge: createElement('span', { className: 'ag-badge dot' }) }))).toContain('ag-badge dot');
  });

  it('shows the title alone, with no source chip beside it and no breadcrumb', () => {
    const html = chat({ source: CANVAS, title: 'Headcount animation' });
    expect(html).toContain('<span class="ibx-author">Headcount animation</span>');
    expect(html).not.toContain('agb-src');
    expect(html).not.toContain('›');
  });

  it('puts a chat’s number on a busy canvas quietly after its name', () => {
    const html = chat({ source: CANVAS, sub: 'Chat 3' });
    expect(html).toContain('<span class="ibx-author">Badge Explorations</span><span class="agb-part">Chat 3</span>');
    expect(html).not.toContain('›');
  });
});

describe('agents panel: section heads', () => {
  it('gives Chats a hover + built like the sidebar’s Projects + (the same .ib button, label and plus icon)', () => {
    const html = renderToStaticMarkup(createElement(SectionHead, { id: 'chats', title: 'Chats', add: { label: 'New chat', run: () => undefined } }));
    expect(html).toMatch(/^<div class="ag-sec with-add" data-flip="sec:chats">Chats<button class="ib" title="New chat" aria-label="New chat"><svg/);
  });

  it('draws a plain title without a +', () => {
    expect(renderToStaticMarkup(createElement(SectionHead, { id: 'agents', title: 'Agents' }))).toBe('<div class="ag-sec" data-flip="sec:agents">Agents</div>');
  });
});
