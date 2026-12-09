// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import { MARK_PETALS } from '../src/shared/agentMark';
import { FLOWER } from './flower';
import { DELETING, INTRO, KEPT, RECIPIENTS, SHARED, UPDATED, WEBSITE } from './privacy';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');
const copy = [INTRO, KEPT, SHARED, WEBSITE, DELETING, UPDATED, ...RECIPIENTS.flatMap((r) => [r.name, r.receives])];

describe('/privacy', () => {
  it('serves the page with every recipient', async () => {
    const res = await convexTest(schema, modules).fetch('/privacy');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('<h1>Privacy</h1>');
    for (const r of RECIPIENTS) expect(html).toContain(`<dt>${r.name}</dt>`);
    expect(html).toContain('<h2>The VDO project website</h2>');
  });

  it('shows the VDO mark above the title, with no em or en dash anywhere', async () => {
    const html = await (await convexTest(schema, modules).fetch('/privacy')).text();
    expect(FLOWER.match(/<path d="([^"]+)"\/>/g)!.map((p) => p.slice(9, -3))).toEqual(MARK_PETALS.map((p) => p.d));
    expect(html).toContain(`<main>${FLOWER}<h1>Privacy</h1>`);
    expect(html).toContain('.mark{display:block;fill:var(--acc);');
    expect(html).toContain('--acc:#E44DE4}');
    expect(html).toContain('--acc:#FF6FFF}}');
    expect(html).not.toMatch(/border-radius:50%/);
    expect(html).not.toMatch(/[\u2013\u2014]/);
  });

  it('names each service that receives data', () => {
    expect(RECIPIENTS.map((r) => r.name)).toEqual(['Convex', 'Google', 'Slack', 'Asana', 'Expo and Apple', 'Your model provider', 'Agents and tools you connect', 'GitHub']);
    const expo = RECIPIENTS.find((r) => r.name === 'Expo and Apple')!.receives;
    expect(expo).toContain('220 characters');
    expect(copy.join(' ')).not.toMatch(/never shares/i);
    expect(WEBSITE).toContain('github.com/autcir/vdo');
    expect(INTRO).toContain('The VDO apps have no ads, no analytics');
  });

  it('uses no dashes', () => {
    for (const text of copy) expect(text).not.toMatch(/[\u2010-\u2015\u2212-]/);
  });
});
