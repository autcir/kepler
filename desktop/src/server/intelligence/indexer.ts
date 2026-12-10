import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import type {
  ArchitectureEdge,
  ArchitectureNode,
  DetectedTechnology,
  IndexedFileRecord,
  IntelligenceQueryResult,
  ProjectIntelligenceIndex,
  Repository,
} from '../../shared/commandCenter';

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'out',
  'build',
  'target',
  '.next',
  '.kepler-worktrees',
  'coverage',
]);

function nowIso(): string {
  return new Date().toISOString();
}

function detectLanguage(path: string): string {
  const ext = extname(path).toLowerCase();
  if (ext === '.tsx') return 'tsx';
  if (ext === '.ts') return 'typescript';
  if (ext === '.jsx' || ext === '.js' || ext === '.mjs' || ext === '.cjs') return 'javascript';
  if (ext === '.rs') return 'rust';
  if (ext === '.py') return 'python';
  if (ext === '.go') return 'go';
  if (ext === '.sql') return 'sql';
  if (ext === '.json') return 'json';
  if (ext === '.css') return 'css';
  if (ext === '.md') return 'markdown';
  if (ext === '.yaml' || ext === '.yml') return 'yaml';
  return 'other';
}

function detectFileKind(relPath: string): IndexedFileRecord['kind'] {
  const lower = relPath.toLowerCase();
  if (lower.includes('.test.') || lower.includes('.spec.') || lower.startsWith('tests/')) return 'test';
  if (/schema|migrat|drizzle|prisma|\.sql$/i.test(lower)) return 'schema';
  if (/router|route|controller|api\./i.test(lower)) return 'api';
  if (/package\.json|tsconfig|vite\.config|cargo\.toml|\.ya?ml$/i.test(lower)) return 'config';
  if (lower.endsWith('.md')) return 'doc';
  return 'source';
}

function walkRepo(
  rootDir: string,
  excludePatterns: string[],
  out: string[],
  maxFiles = 1200,
): void {
  const stack = [rootDir];
  while (stack.length > 0 && out.length < maxFiles) {
    const current = stack.pop()!;
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (out.length >= maxFiles) break;
      if (SKIP_DIRS.has(entry.name)) continue;
      const abs = join(current, entry.name);
      const rel = relative(rootDir, abs).replace(/\\/g, '/');
      if (excludePatterns.some((pat) => pat && rel.includes(pat))) continue;
      if (entry.isDirectory()) {
        stack.push(abs);
      } else if (entry.isFile()) {
        out.push(rel);
      }
    }
  }
}

export function indexLocalRepository(params: {
  repository: Repository;
  projectId: string;
  excludePatterns?: string[];
}): ProjectIntelligenceIndex {
  const { repository, projectId, excludePatterns = [] } = params;
  const ts = nowIso();
  const rootDir = repository.localPath ? resolve(repository.localPath) : resolve(process.cwd());

  let commitSha = repository.indexedCommitSha || 'working-tree';
  let workingTreeDirty = false;
  let branch = repository.defaultBranch || 'main';
  if (existsSync(join(rootDir, '.git'))) {
    try {
      commitSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: rootDir, encoding: 'utf8', timeout: 3000 }).trim() || commitSha;
      branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: rootDir, encoding: 'utf8', timeout: 3000 }).trim() || branch;
      const dirty = execFileSync('git', ['status', '--short'], { cwd: rootDir, encoding: 'utf8', timeout: 3000 }).trim();
      workingTreeDirty = Boolean(dirty);
    } catch {
      // Non-fatal if git is unavailable
    }
  }

  const relPaths: string[] = [];
  if (existsSync(rootDir)) {
    walkRepo(rootDir, excludePatterns, relPaths);
  }

  const files: IndexedFileRecord[] = [];
  const techMap = new Map<string, DetectedTechnology>();
  const apiCatalog: ProjectIntelligenceIndex['apiCatalog'] = [];
  const databaseCatalog: ProjectIntelligenceIndex['databaseCatalog'] = [];
  const testCatalog: ProjectIntelligenceIndex['testCatalog'] = [];
  const securityFindings: ProjectIntelligenceIndex['securityFindings'] = [];
  const technicalDebtFindings: ProjectIntelligenceIndex['technicalDebtFindings'] = [];

  let symbolCount = 0;

  for (const rel of relPaths) {
    const abs = join(rootDir, rel);
    let size = 0;
    try {
      size = statSync(abs).size;
    } catch {
      continue;
    }
    const language = detectLanguage(rel);
    const kind = detectFileKind(rel);
    const fileRecord: IndexedFileRecord = {
      path: rel,
      language,
      kind,
      sizeBytes: size,
      lines: 0,
      symbolCount: 0,
      imports: [],
      exports: [],
      isTest: kind === 'test',
      isApiRoute: kind === 'api',
      isDatabaseSchema: kind === 'schema',
      hash: createHash('sha1').update(`${rel}:${size}`).digest('hex').slice(0, 12),
    };
    files.push(fileRecord);

    if (language === 'typescript' || language === 'tsx') {
      techMap.set('TypeScript', { name: 'TypeScript', category: 'language', source: rel });
    }
    if (language === 'tsx') {
      techMap.set('React', { name: 'React', category: 'ui', source: rel });
    }
    if (language === 'rust') {
      techMap.set('Rust', { name: 'Rust', category: 'language', source: rel });
    }
    if (language === 'python') {
      techMap.set('Python', { name: 'Python', category: 'language', source: rel });
    }

    if (kind === 'test') {
      testCatalog.push({ file: rel, path: rel, runner: language === 'rust' ? 'cargo-test' : 'vitest' });
    }

    if (size > 240_000 || !/\.(ts|tsx|js|jsx|rs|py|sql|json)$/i.test(rel)) continue;
    let content = '';
    try {
      content = readFileSync(abs, 'utf8');
    } catch {
      continue;
    }

    const lines = content.split('\n');
    const exportsCount = (content.match(/\bexport\s+(?:async\s+)?(?:function|class|interface|type|const)\b/g) ?? []).length;
    symbolCount += exportsCount;
    fileRecord.lines = lines.length;
    fileRecord.symbolCount = exportsCount;
    fileRecord.hash = createHash('sha1').update(content).digest('hex').slice(0, 12);

    if (rel.endsWith('package.json')) {
      if (content.includes('"express"')) techMap.set('Express', { name: 'Express', category: 'backend', source: rel });
      if (content.includes('"vite"')) techMap.set('Vite', { name: 'Vite', category: 'bundler', source: rel });
      if (content.includes('"vitest"')) techMap.set('Vitest', { name: 'Vitest', category: 'testing', source: rel });
    }

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const routeMatch = line.match(/router\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/i);
      if (routeMatch && apiCatalog.length < 150) {
        apiCatalog.push({
          method: routeMatch[1].toUpperCase(),
          path: routeMatch[2],
          file: rel,
          filePath: rel,
          line: i + 1,
        });
      }
      const sqlMatch = line.match(/CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+([a-zA-Z0-9_."`]+)/i);
      if (sqlMatch && databaseCatalog.length < 80) {
        databaseCatalog.push({
          name: sqlMatch[1].replace(/["`]/g, ''),
          kind: 'table',
          file: rel,
          filePath: rel,
        });
      }
      if (/(TODO|FIXME|HACK|XXX)\b/.test(line) && technicalDebtFindings.length < 60) {
        technicalDebtFindings.push({
          severity: 'low',
          file: rel,
          filePath: rel,
          line: i + 1,
          summary: line.trim().slice(0, 140),
        });
      }
      if (/\beval\s*\(|dangerouslySetInnerHTML/.test(line) && !rel.includes('.test.') && securityFindings.length < 40) {
        securityFindings.push({
          severity: 'high',
          file: rel,
          filePath: rel,
          line: i + 1,
          summary: `Potentially unsafe dynamic evaluation or HTML injection pattern: ${line.trim().slice(0, 100)}`,
        });
      }
    }
  }

  const rendererFiles = files.filter((f) => f.path.includes('renderer') || f.language === 'tsx').map((f) => f.path).slice(0, 12);
  const serverFiles = files.filter((f) => f.path.includes('server') || f.kind === 'api').map((f) => f.path).slice(0, 12);
  const schemaFiles = files.filter((f) => f.kind === 'schema' || f.path.includes('sqlite')).map((f) => f.path).slice(0, 8);
  const sharedFiles = files.filter((f) => f.path.includes('shared/')).map((f) => f.path).slice(0, 8);

  const nodes: ArchitectureNode[] = [
    {
      id: 'node-ui',
      name: 'Command Center Renderer',
      kind: 'application',
      layer: 'frontend',
      path: rendererFiles[0] || 'src/renderer',
      mainFiles: rendererFiles,
      competentVerticalIds: ['v03-frontend', 'v10-product-ux'],
      imports: [],
      exports: [],
      symbolCount: rendererFiles.length,
    },
    {
      id: 'node-api',
      name: 'Control Plane API & Brain Router',
      kind: 'api',
      layer: 'backend',
      path: serverFiles[0] || 'src/server',
      mainFiles: serverFiles,
      competentVerticalIds: ['v02-backend', 'v01-architecture', 'v04-security'],
      imports: ['node-db', 'node-shared'],
      exports: [],
      symbolCount: apiCatalog.length || serverFiles.length,
    },
    {
      id: 'node-shared',
      name: 'Shared Domain Contracts',
      kind: 'library',
      layer: 'shared',
      path: sharedFiles[0] || 'src/shared',
      mainFiles: sharedFiles,
      competentVerticalIds: ['v01-architecture', 'v02-backend', 'v03-frontend'],
      imports: [],
      exports: [],
      symbolCount: sharedFiles.length,
    },
    {
      id: 'node-db',
      name: 'SQLite WAL & Encrypted Vault Store',
      kind: 'database',
      layer: 'persistence',
      path: schemaFiles[0] || 'src/server/sqliteStore.ts',
      mainFiles: schemaFiles,
      competentVerticalIds: ['v06-database', 'v04-security'],
      imports: [],
      exports: [],
      symbolCount: databaseCatalog.length || schemaFiles.length,
    },
  ];

  const edges: ArchitectureEdge[] = [
    { from: 'node-ui', to: 'node-api', label: 'REST / SSE /api/v1' },
    { from: 'node-api', to: 'node-db', label: 'WAL persistence' },
    { from: 'node-ui', to: 'node-shared', label: 'TypeScript contracts' },
    { from: 'node-api', to: 'node-shared', label: 'TypeScript contracts' },
  ];

  const signature = createHash('sha256')
    .update(`${repository.fullName}:${commitSha}:${files.length}`)
    .digest('hex')
    .slice(0, 12);

  return {
    id: `idx-${randomUUID().slice(0, 8)}`,
    projectId,
    repositoryId: repository.id,
    repositoryFullName: repository.fullName,
    branch,
    status: 'indexed',
    commitSha: commitSha || signature,
    workingTreeDirty,
    filesIndexed: files.length,
    fileCount: files.length,
    symbolCount,
    files,
    technologies: Array.from(techMap.values()),
    nodes,
    architecture: { nodes, edges },
    apiCatalog,
    databaseCatalog,
    testCatalog,
    securityFindings,
    technicalDebtFindings,
    indexedAt: ts,
    updatedAt: ts,
  };
}

export function answerIntelligenceQuestion(
  indexes: ProjectIntelligenceIndex[],
  question: string,
): IntelligenceQueryResult {
  const q = question.trim().toLowerCase();
  const terms = q.split(/[^a-z0-9_/-]+/).filter((t) => t.length >= 2);
  const scoredFiles: Array<{ path: string; score: number }> = [];

  for (const idx of indexes) {
    for (const f of idx.files) {
      let score = 0;
      const lowerPath = f.path.toLowerCase();
      for (const term of terms) {
        if (lowerPath.includes(term)) score += 3;
      }
      if (score > 0) scoredFiles.push({ path: f.path, score });
    }
  }
  scoredFiles.sort((a, b) => b.score - a.score);
  const referencedFiles = Array.from(new Set(scoredFiles.slice(0, 10).map((f) => f.path)));

  const totalFiles = indexes.reduce((s, idx) => s + idx.filesIndexed, 0);
  const totalApis = indexes.reduce((s, idx) => s + idx.apiCatalog.length, 0);
  const totalTests = indexes.reduce((s, idx) => s + idx.testCatalog.length, 0);
  const techList = Array.from(new Set(indexes.flatMap((idx) => idx.technologies.map((t) => t.name))));

  const matchingApis = indexes
    .flatMap((idx) => idx.apiCatalog)
    .filter((api) => terms.some((t) => api.path.toLowerCase().includes(t)))
    .slice(0, 5);

  const lines = [
    `Indexed ${indexes.length} repository index(es): ${totalFiles} files, ${totalApis} API routes, ${totalTests} test suites.`,
    techList.length > 0 ? `Detected stack: ${techList.join(', ')}.` : '',
    referencedFiles.length > 0 ? `Most relevant files: ${referencedFiles.slice(0, 6).join(', ')}.` : '',
    matchingApis.length > 0
      ? `Matching endpoints: ${matchingApis.map((a) => `${a.method} ${a.path}`).join('; ')}.`
      : '',
  ].filter(Boolean);

  return {
    answer: lines.join(' '),
    referencedFiles,
    matchedFiles: referencedFiles,
    referencedMemories: [],
    provenance: indexes.map((idx) => ({
      repositoryFullName: idx.repositoryFullName,
      branch: idx.branch,
      commitSha: idx.commitSha,
      indexedAt: idx.indexedAt,
      status: idx.status,
    })),
    confidence: referencedFiles.length > 0 ? 0.86 : 0.62,
  };
}
