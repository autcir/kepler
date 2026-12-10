import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import type {
  ArchitectureNode,
  DetectedTechnology,
  IntelligenceQueryResult,
  Project,
  ProjectIntelligenceIndex,
  Repository,
} from '../../shared/commandCenter';

const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'coverage', '.kepler-worktrees']);

function walkRepoFiles(
  rootDir: string,
  excludePatterns: string[] = [],
  maxFiles = 400,
): Array<{ abs: string; rel: string; size: number }> {
  const results: Array<{ abs: string; rel: string; size: number }> = [];
  const stack: string[] = [resolve(rootDir)];

  while (stack.length > 0 && results.length < maxFiles) {
    const dir = stack.pop()!;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const abs = join(dir, entry.name);
      const rel = relative(rootDir, abs).replace(/\\/g, '/');
      if (excludePatterns.some((pat) => pat && rel.includes(pat))) continue;
      if (entry.isDirectory()) {
        stack.push(abs);
      } else if (entry.isFile()) {
        try {
          const st = statSync(abs);
          results.push({ abs, rel, size: st.size });
          if (results.length >= maxFiles) break;
        } catch {
          // Skip unreadable file
        }
      }
    }
  }
  return results;
}

export function indexLocalRepository(params: {
  project: Project;
  repository: Repository;
  excludePatterns?: string[];
}): ProjectIntelligenceIndex {
  const { project, repository, excludePatterns = [] } = params;
  const repoRoot = repository.localPath ? resolve(repository.localPath) : '';
  const files = repoRoot && existsSync(repoRoot) ? walkRepoFiles(repoRoot, excludePatterns) : [];

  let commitSha = 'uncommitted';
  if (repoRoot && existsSync(repoRoot)) {
    try {
      commitSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot, encoding: 'utf8', timeout: 2500 }).trim();
    } catch {
      commitSha = createHash('sha1').update(`${repository.id}:${files.length}`).digest('hex').slice(0, 12);
    }
  }

  let symbolCount = 0;
  let apiEndpointsCount = 0;
  let databaseSchemasCount = 0;
  let testSuitesCount = 0;
  let debtFindingsCount = 0;
  let securityFindingsCount = 0;

  const techSet = new Map<string, DetectedTechnology>();
  const indexedFiles: NonNullable<ProjectIntelligenceIndex['files']> = [];

  for (const f of files) {
    const ext = extname(f.rel).toLowerCase();
    const isTest = /\.(test|spec)\.(ts|tsx|js|jsx)$/i.test(f.rel);
    const isSchema = /schema|migration|sqlite|prisma|drizzle/i.test(f.rel) || ext === '.sql';
    if (isTest) testSuitesCount += 1;
    if (isSchema) databaseSchemasCount += 1;

    if (ext === '.ts' || ext === '.tsx') techSet.set('TypeScript', { name: 'TypeScript', category: 'language', confidence: 1 });
    if (ext === '.py') techSet.set('Python', { name: 'Python', category: 'language', confidence: 1 });
    if (ext === '.rs') techSet.set('Rust', { name: 'Rust', category: 'language', confidence: 1 });
    if (f.rel.endsWith('package.json')) techSet.set('Node.js / npm', { name: 'Node.js / npm', category: 'runtime', confidence: 1 });

    indexedFiles.push({
      path: f.rel,
      kind: isTest ? 'test' : isSchema ? 'schema' : 'source',
      language: ext.replace(/^\./, '') || 'text',
    });

    if (f.size <= 250_000 && ['.ts', '.tsx', '.js', '.jsx', '.py', '.rs', '.sql', '.md', '.json'].includes(ext)) {
      try {
        const text = readFileSync(f.abs, 'utf8');
        const syms = text.match(/\b(?:export\s+)?(?:function|class|interface|type|const|def|fn)\s+[A-Za-z0-9_]+/g);
        symbolCount += syms?.length ?? 0;
        const routes = text.match(/\b(?:router|app)\.(?:get|post|put|patch|delete)\s*\(/g);
        apiEndpointsCount += routes?.length ?? 0;
        const debt = text.match(/\b(?:TODO|FIXME|HACK)\b/g);
        debtFindingsCount += debt?.length ?? 0;
        if (/\b(?:eval|child_process\.exec\(|dangerouslySetInnerHTML)\b/.test(text)) {
          securityFindingsCount += 1;
        }
      } catch {
        // Ignore unreadable text
      }
    }
  }

  const archNodes: ArchitectureNode[] = [
    {
      id: 'node-server',
      name: 'Backend API & Services',
      label: 'Backend API & Services',
      kind: 'api',
      mainFiles: indexedFiles.filter((f) => f.path.includes('server/')).slice(0, 6).map((f) => f.path),
      competentVerticalIds: ['v01-architecture', 'v02-backend', 'v04-security'],
    },
    {
      id: 'node-ui',
      name: 'Frontend Application',
      label: 'Frontend Application',
      kind: 'ui',
      mainFiles: indexedFiles.filter((f) => f.path.includes('renderer/') || f.language === 'tsx').slice(0, 6).map((f) => f.path),
      competentVerticalIds: ['v03-frontend', 'v10-ux'],
    },
    {
      id: 'node-data',
      name: 'Persistence & Schemas',
      label: 'Persistence & Schemas',
      kind: 'database',
      mainFiles: indexedFiles.filter((f) => f.kind === 'schema').slice(0, 6).map((f) => f.path),
      competentVerticalIds: ['v06-database', 'v02-backend'],
    },
  ];

  return {
    id: `idx-${randomUUID().slice(0, 10)}`,
    projectId: project.id,
    repositoryId: repository.id,
    commitSha,
    filesIndexed: files.length,
    symbolCount,
    apiEndpointsCount,
    databaseSchemasCount,
    testSuitesCount,
    debtFindingsCount,
    securityFindingsCount,
    technologies: Array.from(techSet.values()),
    architectureNodes: archNodes,
    architecture: { nodes: archNodes },
    files: indexedFiles.slice(0, 200),
    indexedAt: new Date().toISOString(),
  };
}

export function answerIntelligenceQuestion(params: {
  question: string;
  project: Project | null;
  repositories: Repository[];
  indexes: ProjectIntelligenceIndex[];
}): IntelligenceQueryResult {
  const { question, project, repositories, indexes } = params;
  const qTokens = question
    .toLowerCase()
    .split(/[^a-z0-9_-]+/)
    .filter((t) => t.length >= 2);

  const sources: Array<{ filePath: string; snippet: string; score: number }> = [];

  for (const repo of repositories) {
    if (!repo.localPath || !existsSync(repo.localPath)) continue;
    const files = walkRepoFiles(repo.localPath, [], 250);
    for (const f of files) {
      let score = 0;
      const lowerRel = f.rel.toLowerCase();
      for (const tok of qTokens) {
        if (lowerRel.includes(tok)) score += 3;
      }
      let snippet = `${f.rel} (${f.size} bytes)`;
      if (f.size <= 160_000 && /\.(ts|tsx|js|jsx|md|json|py|rs)$/.test(f.rel)) {
        try {
          const content = readFileSync(f.abs, 'utf8');
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i += 1) {
            const lineLower = lines[i].toLowerCase();
            let lineHits = 0;
            for (const tok of qTokens) {
              if (lineLower.includes(tok)) lineHits += 1;
            }
            if (lineHits > 0) {
              score += lineHits * 2;
              snippet = `L${i + 1}: ${lines[i].trim().slice(0, 180)}`;
              break;
            }
          }
        } catch {
          // Ignore
        }
      }
      if (score > 0) {
        sources.push({ filePath: f.rel, snippet, score });
      }
    }
  }

  sources.sort((a, b) => b.score - a.score);
  const topSources = sources.slice(0, 6);

  const answer =
    topSources.length > 0
      ? `Found ${topSources.length} relevant codebase match(es) in ${project?.name ?? 'workspace'} for "${question}": ${topSources
          .map((s) => `${s.filePath} (${s.snippet})`)
          .join('; ')}.`
      : indexes.length === 0
        ? `No repository index has been built yet for ${project?.name ?? 'this project'}. Attach or index a local repository first to query codebase symbols.`
        : `No direct symbol or content matches found across ${indexes.reduce((acc, idx) => acc + idx.filesIndexed, 0)} indexed files for "${question}".`;

  return {
    question,
    answer,
    sources: topSources,
    indexedCount: indexes.reduce((acc, idx) => acc + idx.filesIndexed, 0),
  };
}
