import { describe, expect, it } from 'vitest';
import { checkNewRoutes, greenTestFilesFromLog, judgeReady, owedTests, siblingTestOf } from './readyProof';

const existing = ['src/a/mail.test.ts', 'src/a/store.test.ts', 'src/b/web.test.ts'];

describe('G-PRONTO-FILE: ready only with the tests of the touched files seen green', () => {
  it('finds the sibling test and demands only tests that exist', () => {
    expect(siblingTestOf('src/a/mail.ts')).toBe('src/a/mail.test.ts');
    expect(siblingTestOf('src/a/mail.test.ts')).toBeUndefined();
    expect(owedTests({ touchedFiles: ['src/a/mail.ts', 'src/a/none.ts', 'README.md'], existingTestFiles: existing })).toEqual(['src/a/mail.test.ts']);
  });

  it('refuses the 6/12 case: a branch that changed the secrets filter and ran no test of it', () => {
    const verdict = judgeReady({ touchedFiles: ['src/a/mail.ts', 'src/b/web.ts'], existingTestFiles: existing, greenTestFiles: ['src/a/store.test.ts'] });
    expect(verdict.ok).toBe(false);
    expect(verdict.missingProofs).toEqual(['src/a/mail.test.ts', 'src/b/web.test.ts']);
    expect(verdict.reason).toContain('not ready');
  });

  it('accepts the branch whose owed tests are all green, and a branch with no code', () => {
    expect(judgeReady({ touchedFiles: ['src/a/mail.ts'], existingTestFiles: existing, greenTestFiles: ['src/a/mail.test.ts', 'src/z.test.ts'] }).ok).toBe(true);
    expect(judgeReady({ touchedFiles: ['docs/x.md'], existingTestFiles: existing, greenTestFiles: [] }).ok).toBe(true);
  });

  it('owes a changed test file itself', () => {
    expect(judgeReady({ touchedFiles: ['src/b/web.test.ts'], existingTestFiles: existing, greenTestFiles: [] }).missingProofs).toEqual(['src/b/web.test.ts']);
  });

  it('reads the green files from a vitest log and drops the ones that failed', () => {
    const log = [' ✓ src/a/mail.test.ts (4 tests) 20ms', ' ❯ src/b/web.test.ts (3 tests | 1 failed) 90ms', ' ✓ src/b/web.test.ts (2 tests)', ' ✓ src/a/store.test.ts (1 test)'].join('\n');
    expect(greenTestFilesFromLog(log).sort()).toEqual(['src/a/mail.test.ts', 'src/a/store.test.ts']);
  });
});

describe('G-PRONTO-FILE: a new route comes with its tool and its roles row', () => {
  it('refuses six new routes without tool and row (6/12)', () => {
    const files = ['server/routes/a.ts', 'server/routes/b.ts'];
    const verdict = checkNewRoutes({ addedFiles: files, touchedFiles: files });
    expect(verdict.ok).toBe(false);
    expect(verdict.missing).toHaveLength(2);
  });

  it('accepts the route that brings both, and a branch without new routes', () => {
    const files = ['server/routes/a.ts', 'server/mcp/a_tool.ts', 'docs/route_roles.tsv'];
    expect(checkNewRoutes({ addedFiles: ['server/routes/a.ts'], touchedFiles: files }).ok).toBe(true);
    expect(checkNewRoutes({ addedFiles: ['docs/x.md'], touchedFiles: ['docs/x.md'] }).ok).toBe(true);
  });
});
