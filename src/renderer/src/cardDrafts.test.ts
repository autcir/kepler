// @vitest-environment jsdom
// A card you're writing in keeps its draft, its place and its focus when another card arrives: typing and dictating
// into a Captain's Waiting on you box when the next message brought a ship card used to take the box away with what
// you'd written.
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Captain, CaptainMessage, CaptainView, CapyForm } from '../../shared/captains';
import { Drafts, DRAFTS_KEY } from '../../shared/drafts';
import { syncedDraft } from '../../shared/draftSync';
import type { AskRow } from '../../shared/ask';
import type { ShipRow } from '../../shared/ship';

const state = vi.hoisted(() => ({ view: null as CaptainView | null }));
vi.mock('./integrationsData', async (original) => ({
  ...(await original<typeof import('./integrationsData')>()),
  useCaptain: () => ({ view: state.view, error: null, earlier: [], more: false, loadingEarlier: false, loadEarlier: () => undefined, refresh: async () => undefined }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.animate ??= (() => ({ cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate'];
});

const { drafts } = await import('./drafts');
const { cardDraftKey, holdCards } = await import('./cardDrafts');
const { AskCard, CaptainPane, FormCard } = await import('./Captains');

let root: Root | null = null;
const scrolls = vi.fn();
beforeEach(() => {
  Element.prototype.scrollTo = scrolls as unknown as Element['scrollTo'];
  scrolls.mockClear();
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  for (const k of Object.keys(drafts.snapshot())) drafts.clear(k);
  drafts.flush();
});

const render = (el: ReactElement) => {
  root ??= createRoot(document.body.appendChild(document.createElement('div')));
  act(() => root!.render(el));
};
const field = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Your answer"]');
const typeInto = (el: HTMLTextAreaElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
/** macOS dictation: marked text arriving inside an IME composition, one input event per update. */
const dictate = (el: HTMLTextAreaElement, words: string[]) => {
  act(() => void el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })));
  let said = el.value;
  for (const w of words) typeInto(el, (said = `${said} ${w}`.trim()));
};
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)!;

const captain: Captain = { id: 'maj', name: 'Halcyon', color: '#AE69B1', avatar: { emoji: '🎩' }, status: 'idle', needsYou: true, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0 };
const iconPick: CaptainMessage = { id: 'm-icons', mine: false, at: 1, text: 'The Yoji icon options are ready, and they need your pick.' };
const ship: ShipRow = { repo: 'acme/studio', number: 468, title: 'yoji: name attachments under chat thumbnails', sha: '307fdcb', summary: 'Shows each attachment title under its thumbnail.', state: 'open' };
const shipMessage: CaptainMessage = { id: 'm-468', mine: false, at: 2, text: 'Attachment names are ready for your ship word.', ships: [ship] };
const reply: CapyForm = { kind: 'reply', text: 'Pick one of the 7 icons' };
/** What capy:view returns: the needs-you box under the icon message, then the next message with its ship card, which takes the box away (convex/capy.ts). */
const before: CaptainView = { captain, needs: [], crew: [], ask: reply, messages: [iconPick], before: null };
const after: CaptainView = { ...before, ask: null, messages: [iconPick, shipMessage] };
const source = new Proxy({}, { get: (_, k) => (k === 'then' || k === 'connection' || k === 'peek' ? undefined : k === 'watch' ? () => () => undefined : async () => undefined) }) as never;
const pane = (view: CaptainView) => {
  state.view = view;
  render(createElement(CaptainPane, { id: captain.id, fallback: captain, source, onChanged: () => undefined }));
};

describe('a Captain’s Waiting on you box when the next card arrives', () => {
  it('keeps the same field, its text, its focus and the dictation in progress, with the new card queued below it', () => {
    pane(before);
    const box = field()!;
    act(() => box.focus());
    typeInto(box, 'I like 07 because');
    dictate(box, ['it', 'reads', 'as', 'a', 'flower']);
    scrolls.mockClear();
    pane(after);
    expect(field()).toBe(box);
    expect(box.isConnected).toBe(true);
    expect(box.value).toBe('I like 07 because it reads as a flower');
    expect(document.activeElement).toBe(box);
    const shipCard = document.querySelector('[aria-label^="Ship request"]')!;
    expect(shipCard).not.toBeNull();
    expect(box.compareDocumentPosition(shipCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.body.textContent).toContain('Kept while you write');
    expect(document.body.textContent).toContain('1 new · Jump to latest');
    expect(scrolls).not.toHaveBeenCalled();
  });

  it('keeps the draft through the card closing and a relaunch, and shows it in the box again', () => {
    pane(before);
    typeInto(field()!, 'Go with 02, keep the pink');
    act(() => field()!.blur());
    act(() => root!.unmount());
    root = null;
    drafts.flush();
    const relaunched = new Drafts({ read: () => localStorage.getItem(DRAFTS_KEY), write: () => undefined });
    expect(relaunched.get(cardDraftKey('capy:maj', 'reply:m-icons')).text).toBe('Go with 02, keep the pink');
    pane(before);
    expect(field()!.value).toBe('Go with 02, keep the pink');
  });

  it('lets an empty, unfocused box go when its ask does, as before', () => {
    pane(before);
    expect(field()).not.toBeNull();
    pane(after);
    expect(field()).toBeNull();
    expect(document.querySelector('[aria-label^="Ship request"]')).not.toBeNull();
  });

  it('drops a held box only on Dismiss, which clears its draft', () => {
    pane(before);
    typeInto(field()!, 'Half a thought');
    act(() => field()!.blur());
    pane(after);
    expect(field()!.value).toBe('Half a thought');
    act(() => button('Dismiss').click());
    expect(field()).toBeNull();
    expect(drafts.get(cardDraftKey('capy:maj', 'reply:m-icons')).text).toBe('');
  });
});

describe('a card’s draft', () => {
  const key = cardDraftKey('capy:maj', 'reply:m-icons');
  it('is kept per card id on this Mac only: never synced to the phone or Convex', () => {
    expect(key).toBe('yoji.card.capy:maj:reply:m-icons');
    expect(syncedDraft(key)).toBe(false);
    expect(syncedDraft(cardDraftKey('capy:maj', 'ask:icon'))).toBe(false);
  });

  it('survives the card re-rendering with new wording, and clears only when you send it', async () => {
    const answer = vi.fn(async () => undefined);
    render(createElement(FormCard, { form: reply, url: 'https://capy.ai', answer, draft: key }));
    typeInto(field()!, 'Ship 07');
    render(createElement(FormCard, { form: { kind: 'reply', text: 'Still need your icon pick' }, url: 'https://capy.ai', answer, draft: key }));
    expect(field()!.value).toBe('Ship 07');
    act(() => root!.unmount());
    root = null;
    expect(drafts.get(key).text).toBe('Ship 07');
    render(createElement(FormCard, { form: reply, url: 'https://capy.ai', answer, draft: key }));
    await act(async () => button('Send↵').click());
    expect(answer).toHaveBeenCalledWith('Ship 07');
    expect(drafts.get(key).text).toBe('');
  });

  it('keeps a decision’s Other… answer per card, reopens on it without taking focus, and clears it on send', () => {
    const ask: AskRow = { key: 'icon', title: 'Which icon?', options: [{ label: '07', reply: 'icon: 07' }, { label: '02', reply: 'icon: 02' }], other: true, state: 'open' } as AskRow;
    const draft = cardDraftKey('capy:maj', 'ask:icon');
    const answer = vi.fn(async () => undefined);
    const card = (a: AskRow) => createElement(AskCard, { ask: a, sends: [], answer, retry: () => undefined, draft });
    render(card(ask));
    act(() => button('Other…').click());
    typeInto(field()!, 'A mix of 02 and 07');
    act(() => root!.unmount());
    root = null;
    const outside = document.body.appendChild(document.createElement('input'));
    outside.focus();
    render(card(ask));
    expect(field()!.value).toBe('A mix of 02 and 07');
    expect(document.activeElement).toBe(outside);
    field()!.focus();
    render(card({ ...ask, state: 'closed', by: 'Halcyon' }));
    expect(field()!.value).toBe('A mix of 02 and 07');
    expect(document.activeElement).toBe(field());
    render(card(ask));
    act(() => void field()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
    expect(answer).toHaveBeenCalledWith(expect.stringContaining('A mix of 02 and 07'));
    expect(drafts.get(draft).text).toBe('');
  });
});

describe('holdCards', () => {
  const m = (...ids: string[]) => new Map(ids.map((id) => [id, id.toUpperCase()]));
  it('keeps a card you’re writing in where it was, queues new ones after it, and lets idle ones go', () => {
    const busy = (id: string) => id === 'a';
    expect([...holdCards(m('a', 'b'), m('c'), busy).keys()]).toEqual(['a', 'c']);
    expect([...holdCards(m('a', 'b'), m('b', 'c'), busy).keys()]).toEqual(['a', 'b', 'c']);
    expect([...holdCards(m('a'), m(), () => false).keys()]).toEqual([]);
    expect(holdCards(m('a'), new Map([['a', 'new wording']]), busy).get('a')).toBe('new wording');
  });
});
