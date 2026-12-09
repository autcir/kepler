import { describe, expect, it } from 'vitest';
import { parseMarkdown, type Block } from './markdown';
import { withRefs } from './refs';

const links = (text: string, home: string | null = 'lumen/site') => {
  const out: { text: string; url: string }[] = [];
  const walk = (bs: Block[]) => bs.forEach((b) => {
    const lists = b.kind === 'p' || b.kind === 'h' ? [b.parts] : b.kind === 'ul' || b.kind === 'ol' ? b.items : b.kind === 'quote' ? (walk(b.blocks), []) : [];
    for (const l of lists) for (const p of l) if (p.kind === 'link') out.push({ text: p.text, url: p.url });
  });
  walk(withRefs(parseMarkdown(text), text, home ?? undefined));
  return out;
};

describe('withRefs', () => {
  it('links a bare PR number to the home repo', () => {
    expect(links("Don't merge #198 yet.")).toEqual([{ text: '#198', url: 'https://github.com/lumen/site/pull/198' }]);
  });
  it('leaves a bare number, repo#n and a SHA as text without a home repo', () => {
    expect(links("Don't merge #198 or engine#199, built from b7ec2a8.", null)).toEqual([]);
    expect(links('See lumen/engine#12, then #13.', null).map((l) => l.url)).toEqual(['https://github.com/lumen/engine/pull/12', 'https://github.com/lumen/engine/pull/13']);
  });
  it('uses the repo named nearby for a bare number', () => {
    expect(links('In `firecrawl/firecrawl`, see #42.')[0]!.url).toBe('https://github.com/firecrawl/firecrawl/pull/42');
    expect(links('Opened firecrawl/cli#7, and #8 follows.').map((l) => l.url)).toEqual(['https://github.com/firecrawl/cli/pull/7', 'https://github.com/firecrawl/cli/pull/8']);
  });
  it('links owner/repo#n and repo#n', () => {
    expect(links('See mendableai/firecrawl#12.')).toEqual([{ text: 'mendableai/firecrawl#12', url: 'https://github.com/mendableai/firecrawl/pull/12' }]);
    expect(links('and engine#199')).toEqual([{ text: 'engine#199', url: 'https://github.com/lumen/engine/pull/199' }]);
  });
  it("uses an owner/repo mention of the home repo's owner for a bare number", () => {
    expect(links('Shipped to lumen/engine: #31')[0]).toEqual({ text: '#31', url: 'https://github.com/lumen/engine/pull/31' });
  });
  it('links commit SHAs to the commit, but not plain numbers or words', () => {
    expect(links('Built from b7ec2a8 today.')).toEqual([{ text: 'b7ec2a8', url: 'https://github.com/lumen/site/commit/b7ec2a8' }]);
    expect(links('Order 1234567 and a facade')).toEqual([]);
  });
  it('links thread codes to Capy, not task ids or standards', () => {
    expect(links('ORB-47 and QUI-235 are done; YJ-212 is a task; UTF-8 text.').map((l) => l.text)).toEqual(['ORB-47', 'QUI-235']);
    expect(links('ORB-47')[0]!.url).toBe('https://capy.ai/threads?code=ORB-47');
  });
  it('links bare URLs without trailing punctuation', () => {
    expect(links('Docs at https://docs.capy.ai/api. Done')).toEqual([{ text: 'https://docs.capy.ai/api', url: 'https://docs.capy.ai/api' }]);
  });
  it('leaves code spans, code blocks and existing links alone', () => {
    expect(links('Run `git show b7ec2a8` for #198')).toEqual([{ text: '#198', url: 'https://github.com/lumen/site/pull/198' }]);
    expect(links('```\nORB-47 #12\n```')).toEqual([]);
    expect(links('[the PR](https://github.com/x/y/pull/1)')).toEqual([{ text: 'the PR', url: 'https://github.com/x/y/pull/1' }]);
  });
  it('links inside lists and quotes', () => {
    expect(links('- shipped #5\n\n> see ORB-50').map((l) => l.text)).toEqual(['#5', 'ORB-50']);
  });
});
