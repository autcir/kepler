import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { InboxItem } from '../../shared/integrations';

vi.mock('./integrationsData', async () => {
  const { rowContext, sentVia } = await import('../../shared/integrations');
  return { useIntegrations: () => ({ connections: [] }), useCaptain: () => ({}), openExternal: () => undefined, integrationError: String, relativeTime: () => '2h', chatTaskDraft: () => ({}), rowContext, sentVia };
});
const { InboxRow } = await import('./Inbox');

const item = (over: Partial<InboxItem> = {}): InboxItem => ({
  _id: 'i1', provider: 'slack', connectionId: 'c1', externalId: 'C1:1', kind: 'mention', title: 'Morning, the deck is in the drive', body: '', author: 'Mara Quinn', context: '#studio-launch', url: 'https://slack.com/x', createdAt: 0, read: false, archived: false, ...over,
});
const quoteCaptain = (read: boolean) =>
  item({ kind: 'thread', author: 'Quote Captain', read, latest: { ts: '1.2', author: 'Quote Captain', text: '*2-hour provisional update:* Firecrawl pricing page refresh is on track, copy is in review' } });
const render = (i: InboxItem) => renderToStaticMarkup(createElement(InboxRow, { item: i, on: false, now: 0, onSelect: () => undefined, onMenu: () => undefined }));
const title = (html: string) => /<div class="ibx-title">(.*?)<\/div>/.exec(html)?.[1];
const css = readFileSync(new URL('./Inbox.css', import.meta.url), 'utf8');

describe('an Inbox row looks read or unread only through its own unread style', () => {
  it('draws a bot thread reply that leads with Slack bold as plain text, read or unread', () => {
    for (const read of [true, false]) {
      const html = render(quoteCaptain(read));
      expect(title(html)).toBe('2-hour provisional update: Firecrawl pricing page refresh is on track, copy is in review');
      expect(html).not.toMatch(/<b>|<strong>/);
      expect(html).toContain('Reply in #studio-launch');
    }
    expect(render(quoteCaptain(true))).not.toMatch(/class="ibx-row[^"]*\bunread\b/);
    expect(render(quoteCaptain(false))).toMatch(/class="ibx-row[^"]*\bunread\b/);
    expect(render(quoteCaptain(false))).toContain('aria-label="Unread"');
  });

  it('keeps a normal message plain and marks it unread only while it is', () => {
    expect(title(render(item()))).toBe('Morning, the deck is in the drive');
    expect(render(item())).toMatch(/class="ibx-row[^"]*\bunread\b/);
    expect(render(item({ read: true }))).not.toMatch(/\bunread\b|aria-label="Unread"/);
  });

  it('drops Markdown and Slack bold from the preview, and no rule styles bold in a row title', () => {
    expect(title(render(item({ title: '**Correction on the key:** see *now*', read: true })))).toBe('Correction on the key: see now');
    expect(css).not.toMatch(/\.ibx-title\s+(b|strong)\b/);
    expect(css).toMatch(/\.ibx-title\{[^}]*color:var\(--text-2\)/);
    expect(css).toContain('.ibx-row.unread .ibx-title{color:var(--text)}');
  });
});
