import { describe, expect, it } from 'vitest';
import { parseMarkdown } from './markdown';
import { chatDriveFiles, driveFileUrl, driveFolder, driveTarget, openDriveUrl, driveLink, inlineDriveFiles, inlineVideos, linkedChips, linkedDriveFiles, messageScope, playsInline, resolveDriveCode, withDriveFiles, type DriveFile } from './driveFiles';

const REPORT = "The PDF is ready: [x-viral-formats-report.pdf](drive://user-juniper/renders/launch/x-viral-formats-report.pdf). It's 26 pages, landscape and on brand.";
const pdf: DriveFile = { name: 'x-viral-formats-report.pdf', location: 'user-juniper', path: 'renders/launch/x-viral-formats-report.pdf' };

describe('driveLink', () => {
  it('reads drive:// links and ~/.capy/drive paths', () => {
    expect(driveLink('drive://user-juniper/renders/launch/x-viral-formats-report.pdf')).toEqual(pdf);
    expect(driveLink('/home/user/.capy/drive/user-juniper/renders/launch/x-viral-formats-report.pdf')).toEqual(pdf);
    expect(driveLink('~/.capy/drive/captain-halcyon/reports/notes.md')).toEqual({ name: 'notes.md', location: 'captain-halcyon', path: 'reports/notes.md' });
  });
  it('decodes escaped names and drops a query or fragment', () => {
    expect(driveLink('drive://org-lumen/specs/Launch%20plan.pdf#page=2')).toEqual({ name: 'Launch plan.pdf', location: 'org-lumen', path: 'specs/Launch plan.pdf' });
  });
  it('refuses folders, bare locations, parent hops and other schemes', () => {
    expect(driveLink('drive://user-juniper/renders/breakout/breakout-formats/')).toBeNull();
    expect(driveLink('drive://user-juniper')).toBeNull();
    expect(driveLink('drive://user-juniper/../secrets.md')).toBeNull();
    expect(driveLink('drive://user-juniper/a/%2E%2E/b.md')).toBeNull();
    expect(driveLink('https://example.com/a.pdf')).toBeNull();
    expect(driveLink('file_01ABC')).toBeNull();
  });
});

describe('driveFolder', () => {
  it('reads a link or path that ends in a slash as a folder, keeping the slash', () => {
    const fan = { name: 'hero-fan', location: 'user-juniper', path: 'renders/hero-fan/', folder: true };
    expect(driveFolder('drive://user-juniper/renders/hero-fan/')).toEqual(fan);
    expect(driveFolder('~/.capy/drive/user-juniper/renders/hero-fan/')).toEqual(fan);
    expect(driveFolder('drive://org-lumen/Press%20assets/')).toEqual({ name: 'Press assets', location: 'org-lumen', path: 'Press assets/', folder: true });
  });
  it('leaves files to driveLink, and driveTarget takes either', () => {
    expect(driveFolder('drive://user-juniper/renders/launch/x-viral-formats-report.pdf')).toBeNull();
    expect(driveTarget('drive://user-juniper/renders/launch/x-viral-formats-report.pdf')).toEqual(pdf);
    expect(driveTarget('drive://user-juniper/renders/')).toMatchObject({ path: 'renders/', folder: true });
  });
  it('refuses malformed and foreign links', () => {
    for (const url of ['drive://user-juniper/', 'drive://', 'drive:///renders/', 'drive://user-juniper//', 'drive://user-juniper/renders//', 'drive://user-juniper/../', 'drive://user-juniper/a/%2E%2E/', 'drive://user-juniper/./a/', 'drive://user%2Fjuniper/a/', 'drive://-x/a/', 'drive://us er/a/', 'drive:renders/a/', 'https://capy.ai/drive/', 'javascript://user-juniper/a/', 'file:///home/user/.capy/drive/user-juniper/a/', 'https://evil.example/drive://user-juniper/a/']) {
      expect(driveTarget(url)).toBeNull();
    }
    expect(driveLink('drive://user-juniper/a%5Cb.md')).toBeNull();
    expect(driveLink('drive://user-juniper/a//b.md')).toBeNull();
    expect(driveLink('drive://9lives/a.md')).toBeNull();
  });
});

describe('linkedDriveFiles', () => {
  it('finds links, pictures and full paths once each, without trailing punctuation', () => {
    const text = `${REPORT}\n![cover](/home/user/.capy/drive/user-juniper/renders/office/01.jpg)\nSee ~/.capy/drive/captain-halcyon/notes/plan.md. Again: drive://user-juniper/renders/launch/x-viral-formats-report.pdf`;
    expect(linkedDriveFiles(text).map((f) => `${f.location}/${f.path}`)).toEqual(['user-juniper/renders/launch/x-viral-formats-report.pdf', 'user-juniper/renders/office/01.jpg', 'captain-halcyon/notes/plan.md']);
  });
});

describe('resolveDriveCode', () => {
  const report = { name: 'report.md', mediaType: 'text/markdown', fileId: 'f-report', location: 'captain-halcyon', path: 'reports/launch/report.md' };
  const chat = chatDriveFiles([
    { mine: false, text: REPORT },
    { mine: false, text: 'Two files.', files: [report, { name: 'README.md', mediaType: 'text/markdown', fileId: 'f-a', location: 'user-juniper', path: 'renders/a/README.md' }] },
    { mine: false, text: 'And [README](drive://user-juniper/renders/b/README.md)' },
    { mine: true, text: 'My drive://user-juniper/mine/only-mine.md link' },
  ]);
  const scope = { own: [], chat };

  it('matches a path, a location/path and the end of a path', () => {
    expect(resolveDriveCode('reports/launch/report.md', scope)).toMatchObject({ fileId: 'f-report' });
    expect(resolveDriveCode('captain-halcyon/reports/launch/report.md', scope)).toMatchObject({ fileId: 'f-report' });
    expect(resolveDriveCode('launch/x-viral-formats-report.pdf', scope)).toEqual(pdf);
    expect(resolveDriveCode('renders/a/README.md', scope)).toMatchObject({ fileId: 'f-a' });
  });
  it('matches a filename only one file has', () => {
    expect(resolveDriveCode('x-viral-formats-report.pdf', scope)).toEqual(pdf);
    expect(resolveDriveCode('report.md', scope)).toMatchObject({ path: 'reports/launch/report.md' });
  });
  it('takes a full drive path as written', () => {
    expect(resolveDriveCode('~/.capy/drive/user-juniper/renders/launch/x-viral-formats-report.pdf', scope)).toEqual(pdf);
    expect(resolveDriveCode('drive://org-lumen/AGENTS.md', scope)).toEqual({ name: 'AGENTS.md', location: 'org-lumen', path: 'AGENTS.md' });
  });
  it('leaves a filename two files share alone', () => {
    expect(resolveDriveCode('README.md', scope)).toBeNull();
  });
  it('leaves names and paths that match nothing alone', () => {
    expect(resolveDriveCode('other-report.pdf', scope)).toBeNull();
    expect(resolveDriveCode('reports/x.md', scope)).toBeNull();
    expect(resolveDriveCode('other/x-viral-formats-report.pdf', scope)).toBeNull();
    expect(resolveDriveCode('only-mine.md', scope)).toBeNull();
  });
  it('leaves code alone', () => {
    for (const code of ['foo.ts', 'npm run x', 'src/shared/driveFiles.ts', 'pnpm -s typecheck', 'a.b()', 'process.env.CAPY_KEY', 'https://capy.ai/drive', '--report.md', 'renders/breakout/breakout-formats/', 'report.md && ls']) expect(resolveDriveCode(code, scope)).toBeNull();
  });
  it("prefers the message's own files over the chat's", () => {
    const own = [{ name: 'README.md', fileId: 'f-own' }];
    expect(resolveDriveCode('README.md', { own, chat })).toEqual({ name: 'README.md', fileId: 'f-own' });
    expect(resolveDriveCode('README.md', { own: [...own, { name: 'README.md', fileId: 'f-own2' }], chat })).toBeNull();
  });
});

describe('withDriveFiles', () => {
  it("turns the Captain's drive link into a file with its copy when the chat has one", () => {
    const chat = chatDriveFiles([{ mine: false, text: 'Attached.', files: [{ ...pdf, mediaType: 'application/pdf', fileId: 'f-pdf' }] }]);
    const [p] = withDriveFiles(parseMarkdown(REPORT), messageScope({ mine: false, text: REPORT }, chat));
    expect(p).toMatchObject({ kind: 'p', parts: [{ kind: 'text' }, { kind: 'file', text: 'x-viral-formats-report.pdf', file: { ...pdf, fileId: 'f-pdf' } }, { kind: 'text' }] });
  });
  it('turns drive pictures and resolving code into files, and leaves other code and links', () => {
    const text = 'Read `x-viral-formats-report.pdf` and ![cover](/home/user/.capy/drive/user-juniper/c.jpg), not `foo.ts` or [docs](https://capy.ai)';
    const [b] = parseMarkdown(text);
    const parts = b?.kind === 'p' ? inlineDriveFiles(b.parts, { own: [], chat: [pdf] }) : [];
    expect(parts.map((p) => p.kind)).toEqual(['text', 'file', 'text', 'file', 'text', 'code', 'text', 'link']);
  });
});

describe('drive links in text', () => {
  const FAN = 'Renders are in [renders/hero-fan/](drive://user-juniper/renders/hero-fan/) now.';
  it("turns a Markdown link to a drive folder into a folder that opens (the dead chip it used to be)", () => {
    const [p] = withDriveFiles(parseMarkdown(FAN), { own: [], chat: [] });
    expect(p).toMatchObject({ kind: 'p', parts: [{ kind: 'text', text: 'Renders are in ' }, { kind: 'file', text: 'renders/hero-fan/', file: { name: 'hero-fan', location: 'user-juniper', path: 'renders/hero-fan/', folder: true } }, { kind: 'text', text: ' now.' }] });
  });
  it('turns bare drive:// links to files and folders into files, leaving trailing punctuation and other text', () => {
    const [b] = parseMarkdown('See drive://user-juniper/renders/launch/x-viral-formats-report.pdf, and drive://user-juniper/renders/hero-fan/. Not drive://bad%2F/x or xdrive://user-juniper/a.md');
    const parts = b?.kind === 'p' ? inlineDriveFiles(b.parts, { own: [], chat: [] }) : [];
    expect(parts.map((p) => (p.kind === 'file' ? `file:${p.text}` : p.text))).toEqual(['See ', 'file:drive://user-juniper/renders/launch/x-viral-formats-report.pdf', ', and ', 'file:drive://user-juniper/renders/hero-fan/', '. Not drive://bad%2F/x or xdrive://user-juniper/a.md']);
  });
  it('leaves a malformed drive link a link, so it never opens anything', () => {
    const [b] = parseMarkdown('[up](drive://user-juniper/../secrets/) and [web](https://capy.ai/drive)');
    const parts = b?.kind === 'p' ? inlineDriveFiles(b.parts, { own: [], chat: [] }) : [];
    expect(parts.map((p) => p.kind)).toEqual(['link', 'text', 'link']);
  });
  it("doesn't take a folder link as a picture", () => {
    const [b] = parseMarkdown('![fan](drive://user-juniper/renders/hero-fan/)');
    expect(b?.kind === 'p' ? inlineDriveFiles(b.parts, { own: [], chat: [] }).map((p) => p.kind) : []).toEqual(['image']);
  });
});

describe('videos', () => {
  const clip = { name: 'blade-fan.mp4', mediaType: 'video/mp4', fileId: 'f-clip', location: 'user-juniper', path: 'renders/hero-fan/blade-fan.mp4' };
  const TEXT = 'The cut: [blade-fan.mp4](drive://user-juniper/renders/hero-fan/blade-fan.mp4)';
  it('plays an MP4 or MOV in place only when the chat has its copy', () => {
    expect(playsInline(clip)).toBe(true);
    expect(playsInline({ name: 'take.mov', fileId: 'f-mov' })).toBe(true);
    expect(playsInline({ name: 'take', mediaType: 'video/quicktime', fileId: 'f-mov' })).toBe(true);
    expect(playsInline({ ...clip, fileId: undefined })).toBe(false);
    expect(playsInline({ name: 'take.webm', fileId: 'f-webm' })).toBe(false);
    expect(playsInline({ name: 'notes.pdf', fileId: 'f-pdf' })).toBe(false);
    expect(playsInline({ name: 'clips.mp4', path: 'clips.mp4/', fileId: 'f', folder: true })).toBe(false);
  });
  it("finds the videos a message's text plays, from its own copy or the chat's", () => {
    expect(inlineVideos({ mine: false, text: TEXT, files: [clip] }, [])).toEqual([expect.objectContaining({ fileId: 'f-clip' })]);
    expect(inlineVideos({ mine: false, text: TEXT }, chatDriveFiles([{ mine: false, text: 'Here.', files: [clip] }]))).toEqual([expect.objectContaining({ fileId: 'f-clip' })]);
    expect(inlineVideos({ mine: false, text: TEXT }, [])).toEqual([]);
    expect(inlineVideos({ mine: false, text: 'No video here.', files: [clip] }, [])).toEqual([]);
  });
});

describe('linkedChips', () => {
  it("adds the drive files a Captain message links but didn't deliver", () => {
    expect(linkedChips({ mine: false, text: REPORT }, [])).toEqual([{ ...pdf, mediaType: '' }]);
    expect(linkedChips({ mine: false, text: REPORT, files: [{ name: 'x-viral-formats-report.pdf', mediaType: 'application/pdf', fileId: 'f-pdf' }] }, [])).toEqual([]);
    expect(linkedChips({ mine: true, text: REPORT }, [])).toEqual([]);
  });
});

describe('driveFileUrl', () => {
  it("opens personal, organization and a known Captain's drive at the file, anything else on the Drive page", () => {
    expect(driveFileUrl(pdf)).toBe('https://capy.ai/drive/personal?file=renders%2Flaunch%2Fx-viral-formats-report.pdf');
    expect(driveFileUrl({ location: 'org-lumen', path: 'AGENTS.md' })).toBe('https://capy.ai/drive/organization?file=AGENTS.md');
    expect(driveFileUrl({ location: 'captain-halcyon', path: 'notes/plan.md' }, [{ id: 'jam_halcyon', name: 'Halcyon' }])).toBe('https://capy.ai/thread/jam_halcyon?pane=drive-file%3Anotes%2Fplan.md');
    expect(driveFileUrl({ location: 'captain-someone-else', path: 'a.md' }, [{ id: 'jam_x', name: 'Halcyon' }])).toBe('https://capy.ai/drive');
    expect(driveFileUrl({ location: 'project-orbit', path: 'a.md' })).toBe('https://capy.ai/drive');
  });
  it("opens a folder's listing on the same routes, its path ending in a slash as Capy's own links do", () => {
    expect(driveFileUrl(driveFolder('drive://user-juniper/renders/hero-fan/')!)).toBe('https://capy.ai/drive/personal?file=renders%2Fhero-fan%2F');
    expect(driveFileUrl({ location: 'captain-halcyon', path: 'renders/' }, [{ id: 'jam_halcyon', name: 'Halcyon' }])).toBe('https://capy.ai/thread/jam_halcyon?pane=drive-file%3Arenders%2F');
    for (const f of [driveFolder('drive://org-lumen/a/')!, driveFolder('drive://captain-x/a/')!, pdf]) expect(new URL(driveFileUrl(f)).origin).toBe('https://capy.ai');
  });
  it("opens a project's shared and personal drives on that project's page once the project is known", () => {
    const projects = [{ id: 'proj_1', name: 'Orbit' }, { id: 'proj_2', name: 'Lumen Site' }];
    expect(driveFileUrl({ location: 'project-orbit', path: 'skills/a.md' }, [], projects)).toBe('https://capy.ai/project/proj_1/drive/shared?file=skills%2Fa.md');
    expect(driveFileUrl({ location: 'project-user-lumen-site-juniper', path: 'notes.md' }, [], projects)).toBe('https://capy.ai/project/proj_2/drive/personal?file=notes.md');
    expect(driveFileUrl({ location: 'project-elsewhere', path: 'a.md' }, [], projects)).toBe('https://capy.ai/drive');
  });
  it('asks for the projects only to open a project drive, once', async () => {
    let asked = 0;
    const source = { capyProjects: async () => (asked++, [{ id: 'proj_1', name: 'Orbit' }]) };
    expect(await openDriveUrl({ location: 'user-juniper', path: 'a.md' }, [], source)).toBe('https://capy.ai/drive/personal?file=a.md');
    expect(asked).toBe(0);
    expect(await openDriveUrl({ location: 'project-orbit', path: 'a.md' }, [], source)).toBe('https://capy.ai/project/proj_1/drive/shared?file=a.md');
    expect(await openDriveUrl({ location: 'project-orbit', path: 'b.md' }, [], source)).toBe('https://capy.ai/project/proj_1/drive/shared?file=b.md');
    expect(asked).toBe(1);
  });
});
