// The first screen must not wait for the document editor: Tiptap and ProseMirror are about a third of the renderer's
// JavaScript, and only Documents and a task's description use them. Walks every static import reachable from the
// renderer's entry and checks none of them is the editor; it loads through import() once the first screen is up.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const EDITOR = /^@tiptap\/|^prosemirror-/;
const IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;

function resolveFile(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  for (const f of [base, ...['.ts', '.tsx', '/index.ts', '/index.tsx'].map((x) => base + x)]) if (/\.tsx?$/.test(f) && existsSync(f)) return f;
  return null;
}

/** Every package a file pulls in through static imports, with the chain of files that reaches it. */
function staticPackages(entry: string): Map<string, string[]> {
  const out = new Map<string, string[]>(), seen = new Set<string>();
  const walk = (file: string, chain: string[]) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      if (spec.startsWith('.')) {
        const next = resolveFile(file, spec);
        if (next) walk(next, [...chain, next]);
      } else if (!out.has(spec)) out.set(spec, chain);
    }
  };
  walk(entry, [entry]);
  return out;
}

describe('renderer first load', () => {
  it('reaches no Tiptap or ProseMirror module through a static import', () => {
    const pkgs = staticPackages(resolve(__dirname, 'main.tsx'));
    const editor = [...pkgs].filter(([p]) => EDITOR.test(p)).map(([p, chain]) => `${p} via ${chain.map((f) => f.split('/src/').pop()).join(' → ')}`);
    expect(pkgs.has('react')).toBe(true);
    expect(editor).toEqual([]);
  });
});
