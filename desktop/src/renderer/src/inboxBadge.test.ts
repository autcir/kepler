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
  _id: 'i1', provider: 'slack', connectionId: 'c1', externalId: 'C1:1', kind: 'mention', title: 'Morning', body: '', author: 'Mara Quinn', authorAvatar: 'https://example.com/mara.png', context: '#general', url: 'https://slack.com/x', createdAt: 0, read: false, archived: false, ...over,
});
const render = (i: InboxItem, on = false) => renderToStaticMarkup(createElement(InboxRow, { item: i, on, now: 0, onSelect: () => undefined, onMenu: () => undefined }));
const css = readFileSync(new URL('./Inbox.css', import.meta.url), 'utf8');
const rule = (selector: string) => new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}').exec(css)?.[1];

describe('the source badge on an Inbox row sits in a cutout of the avatar', () => {
  it('draws the mark beside the cut avatar, not inside it, for every provider', () => {
    for (const provider of ['slack', 'asana', 'google'] as const) {
      for (const on of [false, true]) {
        const html = render(item({ provider }), on);
        expect(html).toMatch(/<span class="ibx-avb"><span class="ibx-av cut"[^>]*><img[^>]*><\/span><span class="ibx-badge">/);
      }
    }
  });

  it('masks a hole out of the avatar and gives the badge no plate or ring of its own', () => {
    expect(rule('.ibx-av.cut')).toMatch(/^mask:url\("data:image\/svg\+xml,.*fill-rule='evenodd'/);
    const badge = rule('.ibx-badge');
    expect(badge).toBeDefined();
    expect(badge).not.toMatch(/background|box-shadow|border|outline/);
    expect(css).not.toMatch(/\.ibx-badge\{[^}]*(background|box-shadow)/);
    expect(css).not.toMatch(/\.ibx-row\.on \.ibx-badge/);
  });
});
