import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

export const WORKSPACE_SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'out',
  'build',
  '.next',
  '.playwright-cli',
  'coverage',
]);

const BINARY_EXT_RE = /\.(png|jpg|jpeg|gif|webp|ico|woff2?|ttf|sqlite|db|lock|pdf|zip)$/i;

/**
 * Resolves `relPath` strictly inside `repoRoot`, rejecting NUL bytes, leading slashes,
 * drive-letter paths, and parent escapes (including sibling directories sharing a name prefix).
 * When `blockSensitiveFiles` is enabled, `.git` and `.env*` segments are also rejected.
 */
export function resolveConfinedRepoPath(
  repoRoot: string,
  relPath: string,
  opts?: { blockSensitiveFiles?: boolean },
): string | null {
  if (!relPath || relPath.includes('\0')) return null;
  if (relPath.startsWith('/') || relPath.startsWith('\\') || /^[a-zA-Z]:/.test(relPath)) {
    return null;
  }
  const normalized = relPath.replace(/\\/g, '/');
  if (opts?.blockSensitiveFiles) {
    if (
      normalized === '.git' ||
      normalized.startsWith('.git/') ||
      normalized.includes('/.git/') ||
      normalized.split('/').some((seg) => seg.startsWith('.env'))
    ) {
      return null;
    }
  }
  const base = resolve(repoRoot);
  const target = resolve(base, normalized);
  if (target !== base && !target.startsWith(base + sep)) {
    return null;
  }
  return target;
}

export function resolveSafeFileInsideRoot(repoRoot: string, relPath: string): string | null {
  return resolveConfinedRepoPath(repoRoot, relPath, { blockSensitiveFiles: true });
}

export interface WorkspaceFileEntry {
  path: string;
  size: number;
}

export interface CollectWorkspaceFilesOptions {
  subDir?: string;
  maxDepth?: number;
  maxFiles?: number;
  skipDirs?: ReadonlySet<string>;
}

/**
 * Bounded depth-first workspace traversal excluding `.env*` files and build/dependency folders.
 */
export function collectWorkspaceFiles(
  repoRoot: string,
  opts: CollectWorkspaceFilesOptions = {},
): WorkspaceFileEntry[] {
  const maxDepth = opts.maxDepth ?? 4;
  const maxFiles = opts.maxFiles ?? 250;
  const skipDirs = opts.skipDirs ?? WORKSPACE_SKIP_DIRS;
  const base = resolve(repoRoot);
  const startDir = opts.subDir ? resolveConfinedRepoPath(base, opts.subDir) : base;
  if (!startDir || !existsSync(startDir)) return [];

  const results: WorkspaceFileEntry[] = [];

  function walk(dir: string, depth: number): void {
    if (depth > maxDepth || results.length >= maxFiles) return;
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (results.length >= maxFiles) break;
      if (skipDirs.has(name) || name.startsWith('.env')) continue;
      const full = join(dir, name);
      try {
        const st = statSync(full);
        if (st.isDirectory()) {
          walk(full, depth + 1);
        } else {
          results.push({ path: relative(base, full), size: st.size });
        }
      } catch {
        // Ignore unreadable entries
      }
    }
  }

  walk(startDir, 0);
  return results;
}

export function searchWorkspaceCodebase(
  repoRoot: string,
  query: string,
  maxMatches = 40,
  opts?: { maxDepth?: number; maxFiles?: number },
): Array<{ path: string; line: number; text: string }> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const maxDepth = opts?.maxDepth ?? 5;
  const maxFiles = opts?.maxFiles ?? Number.POSITIVE_INFINITY;
  const entries = collectWorkspaceFiles(repoRoot, { maxDepth, maxFiles });
  const hits: Array<{ path: string; line: number; text: string }> = [];

  for (const entry of entries) {
    if (hits.length >= maxMatches) break;
    if (entry.size > 250_000 || BINARY_EXT_RE.test(entry.path)) continue;
    const full = resolveConfinedRepoPath(repoRoot, entry.path);
    if (!full) continue;
    try {
      const content = readFileSync(full, 'utf8');
      if (!content.toLowerCase().includes(needle)) continue;
      const lines = content.split('\n');
      for (let i = 0; i < lines.length && hits.length < maxMatches; i++) {
        if (lines[i].toLowerCase().includes(needle)) {
          hits.push({ path: entry.path, line: i + 1, text: lines[i].trim().slice(0, 180) });
        }
      }
    } catch {
      // Ignore unreadable entries
    }
  }

  return hits;
}
