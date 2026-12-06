/**
 * G-PRONTO-FILE (6/12 16:20, 5/12 20:00): three branches called "ready" fell in the full round because nobody had run
 * the tests of the files they touched, and new routes were born without an MCP tool or a roles row. A branch is ready only
 * when the tests of the files it touches were seen green in the round, and a new route comes with its tool and its row.
 */

const SOURCE_FILE = /\.(?:ts|tsx|mjs|cjs|js|rs)$/;
const TEST_FILE = /\.(?:test|spec)\.(?:ts|tsx|mjs|js)$|(?:^|\/)tests?\/.*\.rs$|_test\.rs$/;

/** The test file that sits next to a source file: `a/b.ts` becomes `a/b.test.ts`. */
export function siblingTestOf(file: string): string | undefined {
  const match = /^(.*)\.(ts|tsx|mjs|js)$/.exec(file);
  return match && !TEST_FILE.test(file) ? `${match[1]}.test.${match[2] === 'tsx' ? 'tsx' : 'ts'}` : undefined;
}

export interface ReadyInput {
  /** Files the branch changes against its base, as `git diff --name-only` lists them. */
  touchedFiles: string[];
  /** Test files that exist in the checkout (so a missing sibling is not demanded). */
  existingTestFiles: string[];
  /** Test files whose green result is in the log of the round. */
  greenTestFiles: string[];
}

export interface ReadyVerdict {
  ok: boolean;
  /** Tests that must be run (they exist) but were not seen green. */
  missingProofs: string[];
  /** One sentence for the owner when not ok. */
  reason?: string;
}

/** Tests the branch owes: the changed test files themselves plus the sibling test of each changed source file. */
export function owedTests(input: Pick<ReadyInput, 'touchedFiles' | 'existingTestFiles'>): string[] {
  const existing = new Set(input.existingTestFiles);
  const owed = new Set<string>();
  for (const file of input.touchedFiles) {
    if (TEST_FILE.test(file)) {
      owed.add(file);
      continue;
    }
    if (!SOURCE_FILE.test(file)) continue;
    const sibling = siblingTestOf(file);
    if (sibling && existing.has(sibling)) owed.add(sibling);
  }
  return [...owed].sort();
}

/** Ready only if every owed test was seen green. A branch that touches no code owes nothing. */
export function judgeReady(input: ReadyInput): ReadyVerdict {
  const green = new Set(input.greenTestFiles);
  const missing = owedTests(input).filter((test) => !green.has(test));
  if (missing.length === 0) return { ok: true, missingProofs: [] };
  return {
    ok: false,
    missingProofs: missing,
    reason: `not ready: ${missing.length} test file${missing.length === 1 ? '' : 's'} of the touched files not seen green in the round (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ', ...' : ''})`,
  };
}

/** Test files named in a vitest, bun test or jest log, with the status the log gives them. */
export function greenTestFilesFromLog(log: string): string[] {
  const green = new Set<string>();
  for (const line of log.split('\n')) {
    // vitest: " ✓ src/a/b.test.ts (12 tests) 40ms"; bun: "src/a/b.test.ts:"; jest: "PASS src/a/b.test.ts".
    const ok = /^\s*(?:✓|√|PASS)\s+(\S+\.(?:test|spec)\.\w+)/.exec(line);
    if (ok) green.add(ok[1]);
  }
  for (const line of log.split('\n')) {
    const failed = /^\s*(?:✗|×|❯|FAIL)\s+(\S+\.(?:test|spec)\.\w+)/.exec(line);
    if (failed) green.delete(failed[1]);
  }
  return [...green];
}

export interface NewRouteInput {
  /** Files added by the branch (status A). */
  addedFiles: string[];
  /** Files changed by the branch (any status). */
  touchedFiles: string[];
}

/**
 * A new API route (a file added under a `routes` or `api` folder) must come with a tool the agents can call and a row in
 * the roles table. Returns the missing parts; the repo names its own markers through the options.
 */
export function checkNewRoutes(
  input: NewRouteInput,
  markers: { routeFile: RegExp; toolFile: RegExp; rolesFile: RegExp } = {
    routeFile: /(?:^|\/)(?:routes?|api)\/[^/]+\.(?:ts|rs)$/,
    toolFile: /(?:^|\/)(?:mcp|tools?)\//,
    rolesFile: /route_roles\.tsv$/,
  },
): { ok: boolean; missing: string[] } {
  const newRoutes = input.addedFiles.filter((file) => markers.routeFile.test(file) && !TEST_FILE.test(file));
  if (newRoutes.length === 0) return { ok: true, missing: [] };
  const missing: string[] = [];
  if (!input.touchedFiles.some((file) => markers.toolFile.test(file))) missing.push('an MCP tool for the new route');
  if (!input.touchedFiles.some((file) => markers.rolesFile.test(file))) missing.push('a row in route_roles.tsv');
  return { ok: missing.length === 0, missing };
}
