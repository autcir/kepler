import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'vitest';
import { studyCodebaseDirectory } from './repoStudyEngine';

test('studyCodebaseDirectory extracts languages, stack signals, and architectural insights from a real repo fixture', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'kepler-repo-study-'));
  try {
    await fs.mkdir(path.join(tempRoot, 'src'), { recursive: true });
    await fs.mkdir(path.join(tempRoot, '.github', 'workflows'), { recursive: true });
    await fs.writeFile(
      path.join(tempRoot, 'package.json'),
      JSON.stringify({
        name: 'fixture-service',
        scripts: { test: 'vitest run', build: 'vite build' },
        dependencies: { react: '^19.0.0', express: '^5.0.0' },
        devDependencies: { typescript: '^5.8.0', vitest: '^3.0.0' },
      }),
    );
    await fs.writeFile(path.join(tempRoot, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true } }));
    await fs.writeFile(path.join(tempRoot, 'Dockerfile'), 'FROM node:22-alpine\n');
    await fs.writeFile(path.join(tempRoot, '.github', 'workflows', 'ci.yml'), 'name: CI\non: [push]\n');
    await fs.writeFile(path.join(tempRoot, 'README.md'), '# Fixture Service\nDocs.\n');
    await fs.writeFile(path.join(tempRoot, 'src', 'index.ts'), 'export const sum = (a: number, b: number) => a + b;\n');
    await fs.writeFile(path.join(tempRoot, 'src', 'index.test.ts'), 'import { sum } from "./index";\nconsole.log(sum(1, 2));\n');

    const report = studyCodebaseDirectory(tempRoot, 'fixture-service');

    assert.equal(report.repoName, 'fixture-service');
    assert.ok(report.fileCount >= 6);
    assert.ok(report.languages.some((l) => l.language === 'TypeScript'));
    assert.ok(report.stackSignals.some((s) => s.toLowerCase().includes('typescript')));
    assert.ok(report.insights.length >= 2);
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});
