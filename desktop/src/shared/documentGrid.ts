// The Docs home as paper cards: which documents go under Last edited and Earlier, where every folder tile and card
// sits for a given width (so only the lines on screen are drawn, and scroll positions can be worked out without
// them), and where the arrow keys move between them.
import type { DocumentOrder } from './folders';
import { t } from './i18n';

/** A paper is drawn at this width and scaled down to its card. */
export const PAPER_WIDTH = 540;
export const CARD_MIN = 150, CARD_GAP_X = 20, CARD_GAP_Y = 22, CARD_TEXT = 46;
export const FOLDER_MIN = 200, FOLDER_HEIGHT = 50, FOLDER_GAP = 12;
export const LABEL_HEIGHT = 28, SECTION_GAP = 26, PAD_TOP = 24, PAD_BOTTOM = 40;
export const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The card sections: in Last edited order, the past week's documents under Last edited and the rest under Earlier
 * (either may be empty); in any other order, one section.
 */
export function cardGroups<T extends { updatedAt: number }>(documents: readonly T[], order: DocumentOrder, now: number): { label: string; documents: T[] }[] {
  if (order !== 'edited') return [{ label: t('docs.title'), documents: [...documents] }];
  const recent = documents.filter((d) => now - d.updatedAt < RECENT_MS);
  return [{ label: t('docs.group.lastEdited'), documents: recent }, { label: t('docs.group.earlier'), documents: documents.slice(recent.length) }].filter((group) => group.documents.length);
}

export interface GridLine {
  key: string;
  kind: 'label' | 'folders' | 'cards';
  top: number;
  height: number;
  label?: string;
  /** Row keys, left to right: `f:id` for folders, `d:id` for documents. */
  items: string[];
}
export interface GridLayout {
  lines: GridLine[];
  height: number;
  columns: number;
  folderColumns: number;
  /** A card's width; its paper is 5:4 tall and scaled by `card / PAPER_WIDTH`. */
  card: number;
  folder: number;
}

const fit = (width: number, min: number, gap: number) => Math.max(1, Math.floor((width + gap) / (min + gap)));
const chunks = <T,>(items: readonly T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

/** Every line of the home for `width` (the content width, inside padding): folder tiles first, then each card section. */
export function gridLayout(width: number, folders: readonly string[], groups: readonly { label: string; ids: readonly string[] }[]): GridLayout {
  const columns = Math.max(2, fit(width, CARD_MIN, CARD_GAP_X)), folderColumns = fit(width, FOLDER_MIN, FOLDER_GAP);
  const card = (width - CARD_GAP_X * (columns - 1)) / columns, folder = (width - FOLDER_GAP * (folderColumns - 1)) / folderColumns;
  const cardHeight = Math.round(card * 1.25) + CARD_TEXT;
  const lines: GridLine[] = [];
  let top = PAD_TOP;
  const section = (label: string, rows: string[][], kind: 'folders' | 'cards', height: number, gap: number) => {
    if (lines.length) top += SECTION_GAP;
    lines.push({ key: `l:${label}`, kind: 'label', top, height: LABEL_HEIGHT, label, items: [] });
    top += LABEL_HEIGHT;
    rows.forEach((items, i) => {
      if (i) top += gap;
      lines.push({ key: `${kind}:${label}:${i}`, kind, top, height, items });
      top += height;
    });
  };
  if (folders.length) section(t('docs.group.folders'), chunks(folders.map((id) => `f:${id}`), folderColumns), 'folders', FOLDER_HEIGHT, FOLDER_GAP);
  for (const group of groups) if (group.ids.length) section(group.label, chunks(group.ids.map((id) => `d:${id}`), columns), 'cards', cardHeight, CARD_GAP_Y);
  return { lines, height: top + PAD_BOTTOM, columns, folderColumns, card, folder };
}

/** The lines that overlap the view from `top` for `height`, with `overscan` pixels either side. */
export function visibleLines(layout: GridLayout, top: number, height: number, overscan = 400): GridLine[] {
  return layout.lines.filter((line) => line.top + line.height > top - overscan && line.top < top + height + overscan);
}

export function lineOf(layout: GridLayout, key: string): GridLine | undefined {
  return layout.lines.find((line) => line.items.includes(key));
}

/**
 * Where an arrow key goes from `key`: ← and → step through every folder and card in reading order; ↑ and ↓ go to the
 * line above or below, to the item nearest the same spot across (folder tiles and cards are different widths).
 * Null past either end; with no `key`, the first item.
 */
export function gridMove(layout: GridLayout, key: string | null, direction: 'left' | 'right' | 'up' | 'down'): string | null {
  const lines = layout.lines.filter((line) => line.items.length);
  const all = lines.flatMap((line) => line.items);
  if (!key || !all.includes(key)) return all[0] ?? null;
  if (direction === 'left' || direction === 'right') return all[all.indexOf(key) + (direction === 'left' ? -1 : 1)] ?? null;
  const at = lines.findIndex((line) => line.items.includes(key)), target = lines[at + (direction === 'up' ? -1 : 1)];
  if (!target) return null;
  const centre = (line: GridLine, i: number) => {
    const [width, gap] = line.kind === 'folders' ? [layout.folder, FOLDER_GAP] : [layout.card, CARD_GAP_X];
    return i * (width + gap) + width / 2;
  };
  const x = centre(lines[at], lines[at].items.indexOf(key));
  return target.items.reduce((best, item, i) => (Math.abs(centre(target, i) - x) < Math.abs(centre(target, target.items.indexOf(best)) - x) ? item : best), target.items[0]);
}

const FOLDER_COLOURS = ['var(--acc)', 'var(--blue)', 'var(--green)', 'var(--orange)', 'var(--purple)', 'var(--yellow)'];
/** A folder's colour, picked from its id so it never changes and needs no setting. */
export function folderColour(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return FOLDER_COLOURS[Math.abs(hash) % FOLDER_COLOURS.length];
}
