// Signed file links (convex/fileProxy.ts) live for a short window. Apps re-sign them each window: they send the
// window with the inbox queries and thread reads, so a query that wouldn't otherwise run again does, and a media
// element that fails asks for fresher links. Kept free of React so the backend can import it.

/** How long one link window lasts. A link signed in a window expires at the end of the next one, so 1 to 2 hours. */
export const LINK_WINDOW_MS = 3_600_000;

/** The link window `now` falls in, as whole windows since the epoch. */
export const linkHour = (now: number): number => Math.floor(now / LINK_WINDOW_MS);

/**
 * What a signed link points at, the same in every window: the deployment, the route and the file, without the expiry
 * or signature. Null for any other URL.
 */
export function fileKey(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url), q = u.searchParams;
    if (u.pathname.endsWith('/slack/file') && q.get('c') && q.get('u')) return `${u.origin}/slack/file|${q.get('c')}|${q.get('u')}`;
    if (u.pathname.endsWith('/inbox/image') && q.get('f')) return `${u.origin}/inbox/image|${q.get('f')}`;
  } catch {
    return null;
  }
  return null;
}

/** Whether a call failed because the backend is from before link windows and refuses the argument. */
export const refusesWindow = (error: unknown): boolean => error instanceof Error && /extra field `?window`?/.test(error.message);

const expiryOf = (url: string) => Number(new URL(url).searchParams.get('e')) || 0;

/**
 * Swaps each signed link for the latest one the app holds for the same file, so a picture or video that stayed on
 * screen (the lightbox, a cached thread) follows the links a fresh read brought. Other URLs pass through.
 */
export function freshLinks(latest: Iterable<string | undefined>): (url: string | undefined) => string | undefined {
  const newest = new Map<string, string>();
  for (const url of latest) {
    const key = fileKey(url);
    if (!key) continue;
    const had = newest.get(key);
    if (!had || expiryOf(url!) > expiryOf(had)) newest.set(key, url!);
  }
  return (url) => {
    const key = fileKey(url);
    const next = key && newest.get(key);
    return next && expiryOf(next) > expiryOf(url!) ? next : url;
  };
}

/** A picture or video with its signed links swapped for the latest ones (freshLinks). */
export function relinked<M extends { url: string; thumb?: string; video?: string }>(media: M, fresh: (url: string | undefined) => string | undefined): M {
  return { ...media, url: fresh(media.url) ?? media.url, ...(media.thumb ? { thumb: fresh(media.thumb) } : {}), ...(media.video ? { video: fresh(media.video) } : {}) };
}
