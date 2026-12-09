// Files on Captain messages, yours and the Captain's: the local thumbnails of what this device sent (kept for the
// session by the send's clientKey, so the server copy shows them too), and Capy's short-lived links for the rest.
import type { AskImage } from './ask';
import type { CaptainAttachment, CaptainMessage } from './captains';
import type { IntegrationsSource } from './integrations';

export type SentFile = CaptainAttachment & { preview?: string };

const BY_EXT: Record<string, 'image' | 'video' | 'audio'> = { png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', avif: 'image', heic: 'image', mp4: 'video', mov: 'video', m4v: 'video', webm: 'video', mp3: 'audio', m4a: 'audio', wav: 'audio', aac: 'audio', ogg: 'audio', flac: 'audio', aiff: 'audio', aif: 'audio' };
/** How a Captain chat draws a file: by its media type, or by its extension when Capy lists none. */
export function fileKind(f: Pick<CaptainAttachment, 'name' | 'mediaType'>): 'image' | 'video' | 'audio' | 'file' {
  const top = f.mediaType.split('/')[0];
  if (top === 'image' || top === 'video' || top === 'audio') return top;
  return (f.mediaType && f.mediaType !== 'application/octet-stream' ? undefined : BY_EXT[f.name.split('.').pop()?.toLowerCase() ?? '']) ?? 'file';
}
export const isMedia = (f: Pick<CaptainAttachment, 'name' | 'mediaType'>): boolean => ['image', 'video'].includes(fileKind(f));
export const isAudio = (f: Pick<CaptainAttachment, 'name' | 'mediaType'>): boolean => fileKind(f) === 'audio';

/** What chat calls a file: the title its sender gave it, else its file name. */
export const fileLabel = (f: Pick<CaptainAttachment, 'name' | 'title'>): string => f.title?.trim() || f.name;

/** The lightbox's name bar for one page: its title (a file's own, else a picture's caption, else its file name), and the file name under it when that says something else. */
export function mediaLabel(m: { title?: string; caption?: string; name?: string }): { title: string; name?: string } | null {
  const title = m.title?.trim() || m.caption?.trim() || m.name;
  if (!title) return null;
  return m.name && m.name !== title ? { title, name: m.name } : { title };
}

/** Whether a sent file shows as a thumbnail: this device's own copy, or any photo or video Capy can link to (a video's poster is its first frame). */
export const showsThumb = (f: SentFile): boolean => isMedia(f) && (!!f.preview || !!f.fileId);

const sentPreviews = new Map<string, (string | undefined)[]>();
/** The local previews of a send's files, in order, under its clientKey. */
export const rememberPreviews = (key: string, previews: (string | undefined)[]): void => void (previews.some(Boolean) && sentPreviews.set(key, previews));
/** A message's files with the local thumbnails of the send it came from, when this device still has them. */
export function withPreviews(m: Pick<CaptainMessage, 'files' | 'key'>): SentFile[] | undefined {
  const local = m.key ? sentPreviews.get(m.key) : undefined;
  return local ? m.files?.map((f, i) => ({ ...f, preview: local[i] })) : m.files;
}

const links = new Map<string, Promise<{ url: string; expiresAt: string }>>();
/** Capy's link to one file, asked for once and again a minute before it expires. */
export function fileLink(source: Pick<IntegrationsSource, 'captainFileUrl'>, captainId: string, fileId: string): Promise<string> {
  const k = `${captainId}:${fileId}`;
  let got = links.get(k);
  if (!got) {
    got = source.captainFileUrl(captainId, fileId);
    links.set(k, got);
    got.then((r) => setTimeout(() => links.delete(k), Math.max(0, Date.parse(r.expiresAt) - Date.now() - 60_000)), () => links.delete(k));
  }
  return got.then((r) => r.url);
}

/**
 * A message's photos and videos as lightbox pages (local copies first, else Capy's links), and the page of file `i`.
 * Each page carries its file's name, the title its sender gave it, and where its original downloads from.
 */
export async function lightboxPages(source: Pick<IntegrationsSource, 'captainFileUrl'>, captainId: string, files: readonly SentFile[], i: number): Promise<{ pages: { url: string; video?: string; name: string; title?: string; original?: () => Promise<string> }[]; start: number }> {
  const list = files.filter(isMedia);
  const urls = await Promise.all(list.map((f) => f.preview ?? (f.fileId ? fileLink(source, captainId, f.fileId) : Promise.resolve(''))));
  const pages = list.flatMap((f, j) => {
    if (!urls[j]) return [];
    const title = f.title?.trim();
    const page = { name: f.name, ...(title ? { title } : {}), ...(f.fileId ? { original: () => fileLink(source, captainId, f.fileId!) } : {}) };
    return [fileKind(f) === 'video' ? { url: '', video: urls[j], ...page } : { url: urls[j]!, ...page }];
  });
  const at = urls.filter(Boolean).indexOf(urls[list.indexOf(files[i]!)] ?? '');
  return { pages, start: Math.max(0, at) };
}

/** Where a decision card's picture loads from: its https URL as given, Capy's link to the drive file on the Captain's message, or null when the Captain didn't attach that file (the card shows its alt text). */
export function pictureLink(source: Pick<IntegrationsSource, 'captainFileUrl'>, captainId: string, p: Pick<AskImage, 'src' | 'fileId'>): Promise<string> | null {
  if (p.fileId) return fileLink(source, captainId, p.fileId);
  return p.src.startsWith('https://') ? Promise.resolve(p.src) : null;
}
