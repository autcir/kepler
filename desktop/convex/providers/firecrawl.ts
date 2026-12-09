// Firecrawl, the web search and page reader behind plain Chats' web tools (convex/webSearch.ts), on the user's own key
// from Settings › Chats or the deployment's FIRECRAWL_API_KEY. search answers titles, links and snippets; scrape answers
// one page as Markdown. Each failure is a ProviderError that keeps Firecrawl's status and its reason.
import { fetchText, MB } from '../net';
import { ProviderError } from './shared';

const API = 'https://api.firecrawl.dev/v2';
const NAME = 'Firecrawl';

/** One search result as Firecrawl lists it. */
export interface Found { url: string; title: string; description: string }
/** One page read as Markdown, with its title when the page has one. */
export interface Page { url: string; title: string; markdown: string }

async function send<T>(key: string, path: string, body?: unknown, timeoutMs = 45_000): Promise<T> {
  const init = { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) };
  const { res, text } = await fetchText(`${API}${path}`, init, { name: NAME, timeoutMs, maxBytes: 8 * MB });
  if (!res.ok) {
    let message = text.slice(0, 200);
    try {
      const j = JSON.parse(text) as { error?: string; message?: string };
      message = j.error ?? j.message ?? message;
    } catch { /* not JSON */ }
    const what = res.status === 401 || res.status === 403 ? 'refused the key' : res.status === 402 ? 'is out of credits' : `answered ${res.status}`;
    throw new ProviderError(`${NAME} ${what}${message ? `: ${message}` : ''}`, res.status, undefined, Number(res.headers.get('retry-after')) || undefined);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ProviderError(`${NAME} sent an unreadable reply`, 502);
  }
}

/** Proves a key works without spending a credit: its team's credit balance. */
export async function checkKey(key: string): Promise<void> {
  await send(key, '/team/credit-usage', undefined, 20_000);
}

/** The web's top results for a query. */
export async function search(key: string, query: string, limit: number): Promise<Found[]> {
  const r = await send<{ data?: { web?: { url?: string; title?: string; description?: string }[] } }>(key, '/search', { query, limit, sources: [{ type: 'web' }] });
  return (r.data?.web ?? []).flatMap((w) => (typeof w.url === 'string' && w.url ? [{ url: w.url, title: (w.title ?? '').trim(), description: (w.description ?? '').trim() }] : []));
}

/** One page's main content as Markdown. A page Firecrawl reads as an error (a 404, a block) is a ProviderError too. */
export async function scrape(key: string, url: string): Promise<Page> {
  const r = await send<{ data?: { markdown?: string; metadata?: { title?: string; sourceURL?: string; url?: string; statusCode?: number; error?: string } } }>(key, '/scrape', { url, formats: ['markdown'], onlyMainContent: true, timeout: 30_000 }, 60_000);
  const meta = r.data?.metadata ?? {};
  if (meta.statusCode && meta.statusCode >= 400) throw new ProviderError(`The page answered ${meta.statusCode}`, meta.statusCode);
  return { url: meta.url || meta.sourceURL || url, title: (meta.title ?? '').trim(), markdown: r.data?.markdown ?? '' };
}
