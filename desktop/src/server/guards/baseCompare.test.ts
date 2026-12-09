import { describe, expect, it } from 'vitest';
import { compareWithBase, failedTestsFromLog, totalTestsFromLog } from './baseCompare';

const names = (count: number, prefix = 'src/x/f') => Array.from({ length: count }, (_, i) => `${prefix}${i}.test.ts`);

describe('G-BASE: every red is compared with the same proof on the base', () => {
  it('does not charge the branch with the 182 reds that the base has too (6/12)', () => {
    const base = { failed: names(182), total: 4635 };
    const branch = { failed: names(182), total: 4640 };
    const result = compareWithBase(branch, base);
    expect(result.environment).toHaveLength(182);
    expect(result.introduced).toEqual([]);
    expect(result.branchOk).toBe(true);
    expect(result.baseRan).toBe(true);
    expect(result.summary).toContain('182 red on the base too (environment)');
  });

  it('charges the branch only with the red it added', () => {
    const base = { failed: names(3), total: 100 };
    const branch = { failed: [...names(3), 'src/new/a.test.ts > breaks'], total: 101 };
    const result = compareWithBase(branch, base);
    expect(result.introduced).toEqual(['src/new/a.test.ts > breaks']);
    expect(result.branchOk).toBe(false);
  });

  it('reports what the branch fixed', () => {
    const result = compareWithBase({ failed: [], total: 100 }, { failed: names(2), total: 100 });
    expect(result.fixed).toHaveLength(2);
    expect(result.branchOk).toBe(true);
  });

  it('refuses to judge without a real run of the proof on the base', () => {
    expect(compareWithBase({ failed: [], total: 100 }, undefined).branchOk).toBe(false);
    expect(compareWithBase({ failed: [], total: 100 }, { failed: [], total: 0 }).branchOk).toBe(false);
    expect(compareWithBase({ failed: [], total: 0 }, { failed: [], total: 50 }).branchOk).toBe(false);
  });

  it('reads failed tests and the total from a vitest log', () => {
    const log = [' FAIL  src/a/mail.test.ts > filters a reply', ' × src/b/web.test.ts', ' ✓ src/c/ok.test.ts (2 tests)', ' Test Files  2 failed | 1 passed (3)', '      Tests  2 failed | 9 passed (11)'].join('\n');
    expect(failedTestsFromLog(log)).toEqual(['src/a/mail.test.ts > filters a reply', 'src/b/web.test.ts']);
    expect(totalTestsFromLog(log)).toBe(11);
    expect(totalTestsFromLog('bun test v1\n 12 pass\n 1 fail\n')).toBe(13);
    expect(totalTestsFromLog('nothing here')).toBe(0);
  });
});
