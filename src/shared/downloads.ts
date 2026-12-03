// Download for files in chat: the name a download gets and where its original bytes come from. The Mac and phone apps share
// this file; the Mac saves to ~/Downloads (main/media.ts), the phone hands the file to the share sheet.
import { fileKind } from './captainMedia';
import type { CanvasMedia } from './integrations';

const COMPOUND = /(\.tar\.(?:gz|bz2|xz|zst))$/i;

/**
 * Control and invisible characters a written file name drops: a right-to-left override can show
 * "invoice\u202Efdp.command" as "invoicecommand.pdf", and zero-width ones hide inside a name.
 */
export const UNSAFE_NAME_CHARS = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

/** A file name that's safe to write: no folders, no control or invisible characters, never empty or hidden. */
export function downloadName(name: string): string {
  const clean = name.replace(UNSAFE_NAME_CHARS, '').replace(/[/\\:]/g, '-').trim().replace(/^\.+/, '');
  return clean.slice(0, 200) || 'file';
}

/**
 * The first name that isn't taken, the way browsers number downloads: "report.pdf", then "report (1).pdf",
 * "report (2).pdf"… A double extension such as .tar.gz stays whole, and a name without one is numbered at the end.
 */
export function freeName(name: string, taken: (name: string) => boolean): string {
  const ext = COMPOUND.exec(name)?.[1] ?? /(\.[^.\s]{1,10})$/.exec(name.slice(1))?.[1] ?? '';
  const base = ext ? name.slice(0, -ext.length) : name;
  let out = name;
  for (let n = 1; taken(out); n++) out = `${base} (${n})${ext}`;
  return out;
}

/**
 * Where a Captain message's file downloads from, asked for at the moment you download so an expired link is never
 * used: Capy's link to the file as sent (fresh, via `link`), else this device's own copy while Capy has none yet, which
 * is the file itself only for a photo, video or audio, or a local file (a PDF's local preview is a picture of its first page).
 * Null when neither is there yet.
 */
export function originalLink(f: { name: string; mediaType: string; fileId?: string; preview?: string }, link: (fileId: string) => Promise<string>): (() => Promise<string>) | null {
  if (f.fileId) return () => link(f.fileId!);
  const own = f.preview && (fileKind(f) !== 'file' || f.preview.startsWith('file://')) ? f.preview : null;
  return own ? () => Promise.resolve(own) : null;
}

/** Where an agent file downloads from: its own signed link, asked for again each time, never the video's poster. */
export const canvasOriginal = (get: () => Promise<Pick<CanvasMedia, 'url' | 'posterUrl'>>) => async (): Promise<string> => (await get()).url;
