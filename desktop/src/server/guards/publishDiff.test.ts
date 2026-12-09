import { describe, expect, it } from 'vitest';
import { checkPublish, confirmApply, describeChanges, diffRecords, parseNameStatus, previewApply } from './publishDiff';

const published = { title: 'Studio', hero: { logo: 'logo.svg', headline: 'Hello' }, links: [{ url: '/a' }, { url: '/b' }], footer: 'Rights' };

describe('G-PUBBLICA: the draft is compared with the published version, field by field', () => {
  it('stops the 6/12 case: a draft that lost the logo', () => {
    const draft = { ...published, hero: { logo: '', headline: 'Hello again' } };
    const verdict = checkPublish(published, draft);
    expect(verdict.ok).toBe(false);
    expect(verdict.unconfirmedRemovals).toEqual(['hero.logo']);
    expect(verdict.reason).toContain('hero.logo');
    expect(verdict.list).toContain('- hero.logo: logo.svg (REMOVED)');
    expect(verdict.list).toContain('~ hero.headline: Hello -> Hello again');
  });

  it('lets it through once that exact removal is confirmed, and still lists what changes', () => {
    const draft = { ...published, hero: { logo: '', headline: 'Hello' } };
    const verdict = checkPublish(published, draft, ['hero.logo']);
    expect(verdict.ok).toBe(true);
    expect(verdict.list).toHaveLength(1);
  });

  it('treats a missing field, null and an empty list as removals', () => {
    expect(checkPublish(published, { title: 'Studio', hero: { headline: 'Hello' }, links: [], footer: null }).unconfirmedRemovals.sort()).toEqual(['footer', 'hero.logo', 'links[0]', 'links[1]']);
  });

  it('passes the legitimate change: edits and additions only', () => {
    const draft = { ...published, title: 'Studio 2', hero: { ...published.hero, subtitle: 'New' } };
    const verdict = checkPublish(published, draft);
    expect(verdict.ok).toBe(true);
    expect(describeChanges(verdict.changes)).toEqual(['+ hero.subtitle: New', '~ title: Studio -> Studio 2']);
  });

  it('finds no change between equal records', () => {
    expect(diffRecords(published, structuredClone(published))).toEqual([]);
  });
});

describe('G-PUBBLICA: applying a branch needs the list of files it changes', () => {
  const changes = parseNameStatus('M\tsrc/a.ts\nD\tsrc/logo.svg\nA\tsrc/new.ts\nR100\told.ts\tnew2.ts\n');

  it('parses the name-status output', () => {
    expect(changes).toEqual([
      { status: 'R', path: 'new2.ts' },
      { status: 'M', path: 'src/a.ts' },
      { status: 'A', path: 'src/new.ts' },
      { status: 'D', path: 'src/logo.svg' },
    ].sort((a, b) => a.path.localeCompare(b.path)));
  });

  it('refuses to apply without the confirmation and names the removed files', () => {
    const preview = previewApply(changes);
    expect(preview.removed).toEqual(['src/logo.svg']);
    expect(preview.summary).toContain('1 removed');
    expect(confirmApply(preview, undefined).ok).toBe(false);
  });

  it('applies with the hash of the list that was shown, and not with a stale one', () => {
    const preview = previewApply(changes);
    expect(confirmApply(preview, preview.hash).ok).toBe(true);
    const later = previewApply([...changes, { status: 'D', path: 'src/more.ts' }]);
    expect(confirmApply(later, preview.hash).ok).toBe(false);
  });

  it('has nothing to confirm when nothing changes', () => {
    expect(confirmApply(previewApply([]), undefined).ok).toBe(true);
  });
});
