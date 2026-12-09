// Two devices typing in one synced draft (draftSync.ts): a three-way merge of plain text, word by word, of what each
// side changed since the text both started from. Changes in different places combine. Where both changed the same
// spot, both versions are kept, the other device's first, so no word either device typed is lost. Shared by the
// Mac, the phone and the Convex drafts:edit mutation, so every device settles on the same text.
import { common } from './documentMerge';

/** Words, runs of spaces and line breaks, and single other characters (punctuation, emoji). */
const tokens = (text: string): string[] => text.match(/[\p{L}\p{N}\p{M}_]+|\s+|[^\p{L}\p{N}\p{M}_\s]/gu) ?? [];

/** One change: tokens [b0, b1) of the base became tokens [o0, o1) of the other text. */
interface Hunk { b0: number; b1: number; o0: number; o1: number }

/** Where `other` differs from `base`, as hunks in order. */
function hunks(base: string[], other: string[]): Hunk[] {
  const out: Hunk[] = [];
  let b = 0, o = 0;
  for (const [i, j] of [...common(base, other), [base.length, other.length] as [number, number]]) {
    if (i > b || j > o) out.push({ b0: b, b1: i, o0: o, o1: j });
    b = i + 1;
    o = j + 1;
  }
  return out;
}

/** Two changes touch the same spot: their base ranges overlap, or both insert at the same point. */
const clash = (x: { b0: number; b1: number }, y: { b0: number; b1: number }): boolean => (x.b0 < y.b1 && y.b0 < x.b1) || (x.b0 === x.b1 && y.b0 === y.b1 && x.b0 === y.b0);

/** One side's text over base tokens [b0, b1): the base with that side's hunks there applied. */
function side(base: string[], other: string[], list: Hunk[], b0: number, b1: number): string {
  let out = '', b = b0;
  for (const h of list) {
    out += base.slice(b, h.b0).join('') + other.slice(h.o0, h.o1).join('');
    b = h.b1;
  }
  return out + base.slice(b, b1).join('');
}

/** Both changed the same spot: one that already holds the other wins, else theirs then mine, with a space or blank line between. */
function both(theirs: string, mine: string, whole: boolean): string {
  if (theirs.includes(mine)) return theirs;
  if (mine.includes(theirs)) return mine;
  if (whole) return `${theirs.trimEnd()}\n\n${mine.trimStart()}`;
  return /[\p{L}\p{N}]$/u.test(theirs) && /^[\p{L}\p{N}]/u.test(mine) ? `${theirs} ${mine}` : theirs + mine;
}

/**
 * Merges this device's text (`mine`) with the other device's (`theirs`), both changed from `base`. With nothing in
 * common (an empty base, two unrelated drafts) it keeps both, theirs first, a blank line apart, unless one holds the other.
 */
export function mergeText(base: string, mine: string, theirs: string): string {
  if (mine === theirs || theirs === base) return mine;
  if (mine === base) return theirs;
  const was = tokens(base), my = tokens(mine), their = tokens(theirs);
  const mh = hunks(was, my), th = hunks(was, their);
  const all = [...mh.map((h) => ({ ...h, mine: true })), ...th.map((h) => ({ ...h, mine: false }))].sort((a, b) => a.b0 - b.b0 || a.b1 - b.b1);
  let out = '', at = 0;
  for (let i = 0; i < all.length;) {
    const g = { b0: all[i]!.b0, b1: all[i]!.b1 };
    let sides = all[i]!.mine ? 1 : 2, j = i + 1;
    for (; j < all.length && clash(g, all[j]!); j++) {
      g.b1 = Math.max(g.b1, all[j]!.b1);
      sides |= all[j]!.mine ? 1 : 2;
    }
    out += was.slice(at, g.b0).join('');
    const group = all.slice(i, j);
    if (sides === 3) {
      const m = side(was, my, group.filter((h) => h.mine), g.b0, g.b1), t = side(was, their, group.filter((h) => !h.mine), g.b0, g.b1);
      out += m === t ? m : both(t, m, g.b0 === 0 && g.b1 === was.length && m === mine && t === theirs);
    } else for (const h of group) out += (h.mine ? my : their).slice(h.o0, h.o1).join('');
    at = g.b1;
    i = j;
  }
  return out + was.slice(at).join('');
}

/**
 * Where a caret at `pos` in `from` belongs once the text is `to`: it moves with the words around it, stays put for
 * text added after it, and goes to the end of a stretch the other device rewrote around it.
 */
export function mapCaret(from: string, to: string, pos: number): number {
  if (from === to) return pos;
  const a = tokens(from), b = tokens(to);
  let fa = 0, fb = 0, delta = 0, i = 0, j = 0;
  for (const h of hunks(a, b)) {
    for (; i < h.b0; i++) fa += a[i]!.length;
    for (; j < h.o0; j++) fb += b[j]!.length;
    const f0 = fa, t0 = fb;
    for (; i < h.b1; i++) fa += a[i]!.length;
    for (; j < h.o1; j++) fb += b[j]!.length;
    if (pos <= f0) break;
    if (pos < fa) return t0 + Math.min(pos - f0, fb - t0);
    delta = fb - fa;
  }
  return Math.max(0, Math.min(to.length, pos + delta));
}
