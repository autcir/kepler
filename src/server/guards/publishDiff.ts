import { createHash } from 'node:crypto';

/**
 * G-PUBBLICA (6/12): a draft of a site was published without comparing it with the published version, and the logo
 * disappeared. Before every "publish" or "apply" the draft is compared with what is live, field by field, and the
 * list of what changes is shown. A field that exists live and is empty or missing in the draft is a removal: it does
 * not go out unless the person confirmed that exact field.
 */

export type JsonRecord = Record<string, unknown>;

export interface FieldChange {
  /** Dotted path of the field, `hero.logo` or `links[2].url`. */
  path: string;
  kind: 'added' | 'changed' | 'removed';
  before?: unknown;
  after?: unknown;
}

const isRecord = (value: unknown): value is JsonRecord => typeof value === 'object' && value !== null && !Array.isArray(value);

/** True for the values that mean "nothing here": missing, null, empty text, empty list or object. */
function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (isRecord(value)) return Object.keys(value).length === 0;
  return false;
}

/** Every difference between the published record and the draft, field by field, sorted by path. */
export function diffRecords(published: unknown, draft: unknown, path = ''): FieldChange[] {
  if (isRecord(published) && isRecord(draft)) {
    const keys = [...new Set([...Object.keys(published), ...Object.keys(draft)])].sort();
    return keys.flatMap((key) => diffRecords(published[key], draft[key], path ? `${path}.${key}` : key));
  }
  if (Array.isArray(published) && Array.isArray(draft)) {
    const length = Math.max(published.length, draft.length);
    return Array.from({ length }, (_, i) => diffRecords(published[i], draft[i], `${path}[${i}]`)).flat();
  }
  if (JSON.stringify(published) === JSON.stringify(draft)) return [];
  const name = path || '(root)';
  if (isEmpty(published) && !isEmpty(draft)) return [{ path: name, kind: 'added', after: draft }];
  if (!isEmpty(published) && isEmpty(draft)) return [{ path: name, kind: 'removed', before: published }];
  return [{ path: name, kind: 'changed', before: published, after: draft }];
}

/** One line per change, for the person who must confirm. Long values are cut. */
export function describeChanges(changes: FieldChange[]): string[] {
  const show = (value: unknown) => {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return text.length > 60 ? `${text.slice(0, 57)}...` : text;
  };
  return changes.map((c) =>
    c.kind === 'added' ? `+ ${c.path}: ${show(c.after)}` : c.kind === 'removed' ? `- ${c.path}: ${show(c.before)} (REMOVED)` : `~ ${c.path}: ${show(c.before)} -> ${show(c.after)}`,
  );
}

export interface PublishVerdict {
  ok: boolean;
  changes: FieldChange[];
  /** Removed fields that nobody confirmed. */
  unconfirmedRemovals: string[];
  /** The list of what changes, always filled: it is shown even when the publication is allowed. */
  list: string[];
  reason?: string;
}

/**
 * The gate before a publication. `confirmedRemovals` are the paths of the removed fields the person agreed to lose.
 * An empty comparison with a non-empty published record is refused too: a draft that is empty by mistake is a removal of everything.
 */
export function checkPublish(published: unknown, draft: unknown, confirmedRemovals: string[] = []): PublishVerdict {
  const changes = diffRecords(published, draft);
  const list = describeChanges(changes);
  const confirmed = new Set(confirmedRemovals);
  const unconfirmedRemovals = changes.filter((c) => c.kind === 'removed' && !confirmed.has(c.path)).map((c) => c.path);
  if (unconfirmedRemovals.length === 0) return { ok: true, changes, unconfirmedRemovals, list };
  return {
    ok: false,
    changes,
    unconfirmedRemovals,
    list,
    reason: `the draft removes ${unconfirmedRemovals.length} field${unconfirmedRemovals.length === 1 ? '' : 's'} of the published version (${unconfirmedRemovals.slice(0, 4).join(', ')}${unconfirmedRemovals.length > 4 ? ', ...' : ''}): confirm each one or put it back`,
  };
}

/* ---- The same rule for a branch applied to its base: the list of files, and a hash the person must send back. ---- */

export interface FileChange {
  path: string;
  /** Git name-status letter: A added, M modified, D deleted, R renamed. */
  status: string;
}

/** Parses `git diff --name-status` (tab separated; renames carry two paths: the new one is kept). */
export function parseNameStatus(text: string): FileChange[] {
  return text
    .split('\n')
    .map((line) => line.split('\t'))
    .filter((parts) => parts.length >= 2 && /^[AMDRTC]/.test(parts[0]))
    .map((parts) => ({ status: parts[0][0], path: parts[parts.length - 1] }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** Short fingerprint of a change list: the confirmation is valid only for the changes the person saw. */
export function changesHash(changes: FileChange[]): string {
  return createHash('sha256').update(changes.map((c) => `${c.status} ${c.path}`).join('\n')).digest('hex').slice(0, 16);
}

export interface ApplyPreview {
  changes: FileChange[];
  removed: string[];
  hash: string;
  /** One line for the toast or the dialog. */
  summary: string;
}

export function previewApply(changes: FileChange[]): ApplyPreview {
  const removed = changes.filter((c) => c.status === 'D').map((c) => c.path);
  const counts = { A: 0, M: 0, D: 0, other: 0 } as Record<string, number>;
  for (const c of changes) counts[c.status in counts ? c.status : 'other'] += 1;
  return {
    changes,
    removed,
    hash: changesHash(changes),
    summary: `${changes.length} files change: ${counts.A} added, ${counts.M} modified, ${counts.D} removed${counts.other ? `, ${counts.other} other` : ''}`,
  };
}

/** The apply goes ahead only with the hash of the exact list the person saw. */
export function confirmApply(preview: ApplyPreview, confirmedHash: string | undefined): { ok: boolean; reason?: string } {
  if (preview.changes.length === 0) return { ok: true };
  if (!confirmedHash) return { ok: false, reason: `compare first: ${preview.summary}. Confirm the list to apply.` };
  if (confirmedHash !== preview.hash) return { ok: false, reason: 'the branch changed since you looked at the comparison: look again before applying' };
  return { ok: true };
}
