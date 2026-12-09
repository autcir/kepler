// Where a chat opens: back where you left it this session (shared/chatScroll's ChatPlace), the same in the ⌘J panel and
// in the Agents page's panes (the agent, Captains and Capy chats). A list marks each of its messages with data-place.
import { useEffect, useRef, type RefObject } from 'react';
import { chatPlaces, nearBottom, placeOf, placeTop, type ChatPlace, type PlaceRow } from '../../shared/chatScroll';

/** Each chat's place, one store for every view; a chat's key says which kind it is (a yoji Agent chat id, an agent chat, capy:…, local:…). */
const places = chatPlaces();

/** Where you left `chat`: its end if you never opened it. */
export const placeFor = (chat: string): ChatPlace => places.get(chat);

/** The messages in list `el`, measured in its scrolled content. */
function rowsIn(el: HTMLElement): PlaceRow[] {
  const base = el.getBoundingClientRect().top - el.scrollTop;
  return [...el.querySelectorAll<HTMLElement>('[data-place]')].map((r) => {
    const b = r.getBoundingClientRect();
    return { key: r.dataset.place!, top: b.top - base, bottom: b.bottom - base };
  });
}

export interface ChatPlaceHold {
  /** The chat that's back at its place, or null while none is (one still loading). */
  chat: () => string | null;
  /** Puts `chat` back at its place before it paints and holds it there while it lays out; whether it's at its end, following. */
  open: (chat: string) => boolean;
  /** Forgets the chat on screen while another one loads. */
  close: () => void;
  /** Remembers where the chat on screen is now: its end while it follows, else the message at the top of the view. */
  save: (pinned: boolean) => void;
  /** Whether it's still held at its place: until you touch the list, something new lands, or you send or jump. */
  holding: () => boolean;
  release: () => void;
}

/** Keeps the place of the chat in scrolling list `doc`. Opening one never shows its top and never scrolls there. */
export function useChatPlace(doc: RefObject<HTMLElement | null>): ChatPlaceHold {
  const s = useRef({ chat: null as string | null, holding: false }).current;
  const putBack = () => {
    const el = doc.current;
    if (el && s.chat) el.scrollTop = placeTop(places.get(s.chat), rowsIn(el), el.scrollHeight, el.clientHeight);
  };
  const hold = useRef<ChatPlaceHold>({
    chat: () => s.chat,
    open: (chat) => {
      s.chat = chat;
      s.holding = true;
      putBack();
      const el = doc.current;
      if (!el) return true;
      const pinned = places.get(chat).end || nearBottom(el.scrollHeight, el.scrollTop, el.clientHeight);
      places.set(chat, placeOf(rowsIn(el), el.scrollTop, pinned));
      return pinned;
    },
    close: () => {
      s.chat = null;
      s.holding = false;
    },
    save: (pinned) => {
      const el = doc.current;
      if (el && s.chat) places.set(s.chat, placeOf(rowsIn(el), el.scrollTop, pinned));
    },
    holding: () => s.holding,
    release: () => void (s.holding = false),
  }).current;
  useEffect(() => {
    const el = doc.current;
    if (!el) return;
    const touched = () => void (s.holding = false);
    const touches = ['wheel', 'pointerdown', 'touchstart', 'keydown'] as const;
    for (const t of touches) el.addEventListener(t, touched, { passive: true });
    const ro = new ResizeObserver(() => s.holding && putBack());
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    const mo = new MutationObserver((changes) => {
      for (const c of changes) {
        for (const n of c.addedNodes) if (n instanceof Element) ro.observe(n);
        for (const n of c.removedNodes) if (n instanceof Element) ro.unobserve(n);
      }
    });
    mo.observe(el, { childList: true });
    return () => {
      for (const t of touches) el.removeEventListener(t, touched);
      ro.disconnect();
      mo.disconnect();
    };
  }, []);
  return hold;
}
