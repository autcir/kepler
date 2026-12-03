import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: {}, BrowserWindow: class {}, nativeTheme: {} }));

const { acknowledgementsHtml, LICENSE_FILES } = await import('./acknowledgements');

const ROOT = join(__dirname, '../..');

describe('acknowledgements', () => {
  it('ships every text the window lists, under the name the window reads', () => {
    const builder = createRequire(import.meta.url)(join(ROOT, 'electron-builder.cjs'));
    const licences = LICENSE_FILES.map(({ from }) => ({ from, to: `licenses/${basename(from)}` }));
    expect(builder.extraResources.filter(({ to }: { to: string }) => to.startsWith('licenses/'))).toEqual(licences);
    expect(builder.extraResources).toContainEqual({ from: 'out/vdo-tools', to: 'vdo-tools' });
    for (const { from } of LICENSE_FILES) expect(statSync(join(ROOT, from)).size, from).toBeGreaterThan(0);
  });

  it('has the release check every shipped text', () => {
    const verify = readFileSync(join(ROOT, '.github/workflows/release.yml'), 'utf8').split('- name: Verify')[1].split('- name:')[0];
    for (const { from } of LICENSE_FILES) expect(verify, from).toMatch(new RegExp(`\\b${basename(from).replace(/\./g, '\\.')}\\b`));
  });

  it('ships the GNU texts heic-to needs and both font licences', () => {
    expect(readFileSync(join(ROOT, 'licenses/LGPL-3.0.txt'), 'utf8')).toMatch(/^\s*GNU LESSER GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/);
    expect(readFileSync(join(ROOT, 'licenses/GPL-3.0.txt'), 'utf8')).toMatch(/^\s*GNU GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/);
    const names = LICENSE_FILES.map(({ from }) => basename(from));
    expect(names).toEqual(expect.arrayContaining(['LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md', 'THIRD_PARTY_LICENSES.txt', 'Inter-OFL.txt', 'GeistMono-OFL.txt']));
  });

  it('shows the texts as escaped text with no script', () => {
    const html = acknowledgementsHtml([{ title: 'A <b>', file: 'A.txt', text: '<script>alert(1)</script> & "x"' }, { title: 'B', file: 'B.txt', text: 'b' }]);
    expect(html).not.toMatch(/<script/i);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;');
    expect(html).toContain('<label for="pick-1">B</label>');
    expect(html).not.toMatch(/href=/);
    expect(html).toContain("default-src 'none'");
  });
});
