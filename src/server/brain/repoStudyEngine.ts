import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';

export interface RepoStudyInsight {
  title: string;
  category: 'best_practice' | 'architecture' | 'lesson' | 'security';
  summary: string;
  rule: string;
  evidencePaths: string[];
  tags: string[];
}

export interface RepoStudyReport {
  repoName: string;
  rootPath: string;
  studiedAt: string;
  fileCount: number;
  languages: Array<{ language: string; files: number }>;
  stackSignals: string[];
  insights: RepoStudyInsight[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.cache',
  'coverage',
  '.kepler-worktrees',
  '__pycache__',
  'target',
  'vendor',
]);

const EXT_TO_LANG: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript',
  '.mjs': 'JavaScript',
  '.py': 'Python',
  '.go': 'Go',
  '.rs': 'Rust',
  '.java': 'Java',
  '.kt': 'Kotlin',
  '.rb': 'Ruby',
  '.php': 'PHP',
  '.cs': 'C#',
  '.css': 'CSS',
  '.scss': 'SCSS',
  '.sql': 'SQL',
  '.yml': 'YAML',
  '.yaml': 'YAML',
  '.sh': 'Shell',
};

function scanFilesBounded(rootDir: string, maxFiles = 600): string[] {
  const root = resolve(rootDir);
  const results: string[] = [];
  const queue: string[] = [root];

  while (queue.length > 0 && results.length < maxFiles) {
    const dir = queue.shift()!;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (entry.name.startsWith('.env')) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        queue.push(full);
      } else if (entry.isFile()) {
        results.push(relative(root, full).replace(/\\/g, '/'));
      }
    }
  }
  return results;
}

function safeReadSnippet(rootDir: string, relPath: string, maxBytes = 12_000): string | null {
  if (relPath.split('/').some((seg) => seg.startsWith('.env'))) return null;
  const full = resolve(rootDir, relPath);
  if (!full.startsWith(resolve(rootDir))) return null;
  if (!existsSync(full)) return null;
  try {
    if (!statSync(full).isFile()) return null;
    return readFileSync(full, 'utf8').slice(0, maxBytes);
  } catch {
    return null;
  }
}

/**
 * Pure deterministic repository analyzer that inspects a real local/cloned codebase
 * on disk and distills actionable Best Practices, Architecture Patterns, and Lessons
 * Learned ready to ingest into Kepler's Central Brain Memory.
 */
export function studyCodebaseDirectory(rootDir: string, repoLabel?: string): RepoStudyReport {
  const root = resolve(rootDir);
  const files = scanFilesBounded(root, 600);
  const fileSet = new Set(files);

  // 1. Language distribution
  const langCounts = new Map<string, number>();
  for (const f of files) {
    const lang = EXT_TO_LANG[extname(f).toLowerCase()];
    if (lang) langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1);
  }
  const languages = [...langCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([language, count]) => ({ language, files: count }));

  const stackSignals: string[] = [];
  const insights: RepoStudyInsight[] = [];

  // 2. Inspect package.json (Node / TypeScript / React / Next / Express / Electron)
  const pkgRaw = safeReadSnippet(root, 'package.json');
  let pkgName = repoLabel || root.split(/[\\/]/).filter(Boolean).at(-1) || 'repository';
  if (pkgRaw) {
    try {
      const pkg = JSON.parse(pkgRaw) as {
        name?: string;
        scripts?: Record<string, string>;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      if (!repoLabel && pkg.name) pkgName = pkg.name;
      const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
      const scripts = pkg.scripts ?? {};

      if (deps.next) stackSignals.push('Next.js');
      if (deps.react) stackSignals.push('React');
      if (deps.vite) stackSignals.push('Vite');
      if (deps.express) stackSignals.push('Express');
      if (deps.electron) stackSignals.push('Electron');
      if (deps.typescript) stackSignals.push('TypeScript');
      if (deps.tailwindcss) stackSignals.push('Tailwind CSS');
      if (deps.vitest || deps.jest) stackSignals.push(deps.vitest ? 'Vitest' : 'Jest');
      if (deps['@google/genai']) stackSignals.push('Gemini SDK');
      if (deps.prisma || deps['drizzle-orm']) stackSignals.push(deps.prisma ? 'Prisma' : 'Drizzle ORM');

      const qualityScripts = Object.keys(scripts).filter((k) =>
        /^(test|lint|typecheck|build|check|format)/i.test(k),
      );
      if (qualityScripts.length > 0) {
        insights.push({
          title: `Verification Gate Pipeline (${pkgName})`,
          category: 'best_practice',
          summary: `Repository defines automated quality gates: ${qualityScripts.map((s) => `npm run ${s}`).join(', ')}.`,
          rule: `Before finishing any change in ${pkgName}, always run the repo verification commands (${qualityScripts
            .slice(0, 4)
            .map((s) => `npm run ${s}`)
            .join(' && ')}) and confirm zero regressions.`,
          evidencePaths: ['package.json'],
          tags: ['repo-study', 'verification', 'best-practice'],
        });
      }
    } catch {
      // Ignore malformed package.json
    }
  }

  // 3. Inspect tsconfig.json strictness
  const tsconfigPath = ['tsconfig.json', 'tsconfig.web.json', 'tsconfig.node.json'].find((p) =>
    fileSet.has(p),
  );
  if (tsconfigPath) {
    const tsRaw = safeReadSnippet(root, tsconfigPath) ?? '';
    const isStrict = /"strict"\s*:\s*true/.test(tsRaw);
    insights.push({
      title: `TypeScript Contract Discipline (${pkgName})`,
      category: 'best_practice',
      summary: isStrict
        ? `${tsconfigPath} enforces strict TypeScript checking across modules.`
        : `${tsconfigPath} found; prefer strict typing and explicit shared DTO interfaces.`,
      rule: `Maintain end-to-end TypeScript safety in ${pkgName}: avoid \`any\`, share API contract types cleanly, and verify with \`tsc --noEmit\`.`,
      evidencePaths: [tsconfigPath],
      tags: ['repo-study', 'typescript', 'best-practice'],
    });
  }

  // 4. Inspect Architecture Boundaries (server / client / shared / docs)
  const topDirs = new Set(files.map((f) => f.split('/')[0]).filter(Boolean));
  const hasLayeredSrc =
    files.some((f) => f.startsWith('src/server/')) ||
    files.some((f) => f.startsWith('src/shared/')) ||
    files.some((f) => f.startsWith('src/renderer/'));
  if (hasLayeredSrc) {
    const layers = ['src/shared', 'src/server', 'src/renderer', 'src/main', 'src/preload'].filter((l) =>
      files.some((f) => f.startsWith(`${l}/`)),
    );
    insights.push({
      title: `Modular Boundary Separation (${pkgName})`,
      category: 'architecture',
      summary: `Codebase separates concerns cleanly across ${layers.join(', ')}.`,
      rule: `Respect module boundaries in ${pkgName}: place shared contracts in src/shared, keep privileged secrets and disk/git operations strictly in src/server, and keep UI components pure in src/renderer.`,
      evidencePaths: layers.slice(0, 4),
      tags: ['repo-study', 'architecture', 'boundaries'],
    });
  } else if (topDirs.size > 0) {
    insights.push({
      title: `Top-Level Workspace Layout (${pkgName})`,
      category: 'architecture',
      summary: `Primary repository directories: ${[...topDirs].slice(0, 8).join(', ')} (${files.length} files scanned).`,
      rule: `Follow existing directory conventions in ${pkgName} (${[...topDirs].slice(0, 6).join(', ')}) instead of introducing duplicate parallel folder structures.`,
      evidencePaths: [...topDirs].slice(0, 4),
      tags: ['repo-study', 'architecture'],
    });
  }

  // 5. Test Coverage Pattern
  const testFiles = files.filter((f) => /\.(test|spec)\.(ts|tsx|js|jsx|py|go)$/.test(f));
  if (testFiles.length > 0) {
    stackSignals.push(`${testFiles.length} test files`);
    insights.push({
      title: `Automated Test Patterns (${pkgName})`,
      category: 'lesson',
      summary: `Detected ${testFiles.length} automated test files (e.g. ${testFiles.slice(0, 3).join(', ')}).`,
      rule: `Mirror the existing co-located test convention in ${pkgName} by adding deterministic unit tests alongside every new pure logic module or API route.`,
      evidencePaths: testFiles.slice(0, 4),
      tags: ['repo-study', 'testing', 'lesson'],
    });
  } else {
    insights.push({
      title: `Lesson: Add Unit Test Harness (${pkgName})`,
      category: 'lesson',
      summary: `No unit test files detected among ${files.length} scanned files.`,
      rule: `When modifying critical business logic in ${pkgName}, decouple pure functions and add focused deterministic tests to prevent regressions.`,
      evidencePaths: ['package.json'].filter((p) => fileSet.has(p)),
      tags: ['repo-study', 'testing', 'lesson'],
    });
  }

  // 6. Security & Docs / Agent Guidelines (AGENTS.md, README.md, CI workflows, Dockerfile)
  const docGuides = ['AGENTS.md', 'CLAUDE.md', 'CONTRIBUTING.md', 'SECURITY.md', 'README.md'].filter((p) =>
    fileSet.has(p),
  );
  if (docGuides.length > 0) {
    const primaryGuide = docGuides[0];
    const snippet = (safeReadSnippet(root, primaryGuide, 1600) ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .slice(0, 3)
      .join(' ')
      .slice(0, 240);
    insights.push({
      title: `Repository Conventions from ${primaryGuide}`,
      category: 'best_practice',
      summary: snippet || `Authoritative project guidelines documented in ${docGuides.join(', ')}.`,
      rule: `Always honor repository conventions documented in ${docGuides.join(', ')} before proposing architectural or workflow edits in ${pkgName}.`,
      evidencePaths: docGuides,
      tags: ['repo-study', 'conventions', 'docs'],
    });
  }

  const hasCi = files.some((f) => f.startsWith('.github/workflows/'));
  const hasDocker = fileSet.has('Dockerfile') || fileSet.has('docker-compose.yml');
  if (hasCi) stackSignals.push('GitHub Actions CI');
  if (hasDocker) stackSignals.push('Docker');

  // 7. Security hygiene insight
  insights.push({
    title: `Security & Path Confinement Guardrail (${pkgName})`,
    category: 'security',
    summary: `Scanned ${files.length} source files while skipping .env secrets and generated artifacts.`,
    rule: `Never hardcode credentials, commit .env files, or use unsanitized shell interpolation in ${pkgName}. Parameterize all DB queries and confine filesystem/git operations to verified workspace roots.`,
    evidencePaths: [hasCi ? '.github/workflows' : 'src'].filter(Boolean),
    tags: ['repo-study', 'security', 'lesson'],
  });

  // 8. Recent Git Commit Style (non-fatal if not a git repo)
  try {
    const log = execFileSync('git', ['log', '-n', '5', '--pretty=format:%s'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 2000,
    }).trim();
    if (log) {
      const commits = log.split('\n').filter(Boolean);
      const usesConventional = commits.some((c) => /^(feat|fix|chore|refactor|docs|test)(\(.+\))?:/i.test(c));
      if (usesConventional) {
        stackSignals.push('Conventional Commits');
        insights.push({
          title: `Git Commit Convention (${pkgName})`,
          category: 'lesson',
          summary: `Recent commits follow Conventional Commits (e.g. "${commits[0].slice(0, 72)}").`,
          rule: `Format commit messages and PR titles in ${pkgName} using Conventional Commits (feat:, fix:, refactor:, test:, docs:).`,
          evidencePaths: ['.git'],
          tags: ['repo-study', 'git', 'best-practice'],
        });
      }
    }
  } catch {
    // Directory may not be a git checkout
  }

  return {
    repoName: pkgName,
    rootPath: root,
    studiedAt: new Date().toISOString(),
    fileCount: files.length,
    languages,
    stackSignals: [...new Set(stackSignals)],
    insights,
  };
}
