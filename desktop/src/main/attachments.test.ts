import { afterEach, describe, expect, it } from 'vitest';
import { opensInApp, safeFileName } from './attachments';

describe('safeFileName', () => {
  it('drops path parts, control and invisible characters, and edge dots', () => {
    expect(safeFileName('../../.ssh/authorized_keys')).toBe('-..-.ssh-authorized_keys');
    expect(safeFileName('invoice\u202Efdp.command')).toBe('invoicefdp.command');
    expect(safeFileName('a\u200Bb\u0000c.pdf')).toBe('abc.pdf');
    expect(safeFileName('.hidden.pdf')).toBe('hidden.pdf');
    expect(safeFileName('run.command. ')).toBe('run.command');
    expect(safeFileName('a:b\\c/d.png')).toBe('a-b-c-d.png');
    expect(safeFileName('')).toBe('file');
    expect(safeFileName('...')).toBe('file');
  });

  it('keeps the extension when it shortens a long name', () => {
    const name = safeFileName(`${'x'.repeat(300)}.pdf`);
    expect(name).toHaveLength(200);
    expect(name.endsWith('.pdf')).toBe(true);
  });
});

describe('opensInApp', () => {
  it('opens documents, pictures and media', () => {
    for (const n of ['Q3 report.pdf', 'photo.HEIC', 'notes.docx', 'clip.mov', 'Deck.key', 'sheet.numbers', 'readme.md', 'song.m4a']) expect(opensInApp(n), n).toBe(true);
  });

  it('never opens a kind that can run code', () => {
    for (const n of ['x.command', 'x.terminal', 'x.app', 'x.pkg', 'x.sh', 'x.scpt', 'x.jar', 'x.workflow', 'x.fileloc', 'x.webloc', 'x.inetloc', 'x.html', 'x.svg', 'x.zip', 'x.dmg', 'x.py', 'x.docm', 'photo.png.command', 'noext', 'x.']) expect(opensInApp(n), n).toBe(false);
    expect(opensInApp(safeFileName('invoice\u202Efdp.command'))).toBe(false);
  });

  describe('on Windows', () => {
    const platform = process.platform;
    afterEach(() => Object.defineProperty(process, 'platform', { value: platform, configurable: true }));

    it('only shows legacy Office files and RTF, which can carry macros or embedded objects, and still opens the rest', () => {
      Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
      for (const n of ['budget.doc', 'Q3.XLS', 'deck.ppt', 'letter.rtf']) expect(opensInApp(n), n).toBe(true);
      Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
      for (const n of ['budget.doc', 'Q3.XLS', 'deck.ppt', 'letter.rtf', 'x.docm', 'x.exe', 'invoice.pdf.exe']) expect(opensInApp(n), n).toBe(false);
      for (const n of ['notes.docx', 'sheet.xlsx', 'deck.pptx', 'Q3 report.pdf', 'photo.png', 'data.csv']) expect(opensInApp(n), n).toBe(true);
    });
  });
});
