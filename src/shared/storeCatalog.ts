import type { AgentSkill, MemoryEntry, MemoryType } from './commandCenter';

export type StoreCategory = 'themes' | 'skills' | 'mcp' | 'plugins' | 'policies';

export interface InstalledMcpServer {
  id: string;
  slug: string;
  name: string;
  description: string;
  transport: 'http' | 'stdio';
  endpointUrl?: string;
  command?: string;
  category: 'code' | 'data' | 'browser' | 'ops' | 'docs' | 'memory';
  tools: string[];
  enabled: boolean;
  status?: 'installed' | 'connected' | 'error';
  source: 'curated' | 'registry' | 'custom';
  secretEnvVar?: string;
  hasSecret?: boolean;
  lastTestedAt?: string;
  lastError?: string;
  installedAt: string;
  updatedAt?: string;
}

export interface CuratedMcpCatalogItem {
  slug: string;
  name: string;
  description: string;
  transport: 'http' | 'stdio';
  defaultEndpointUrl?: string;
  defaultCommand?: string;
  category: InstalledMcpServer['category'];
  tools: string[];
}

export interface InstalledPlugin {
  id: string;
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: 'language' | 'lint' | 'testing' | 'git' | 'security' | 'database' | 'api' | 'devops';
  capabilities: string[];
  enabled: boolean;
  source: 'curated' | 'open_vsx' | 'custom';
  installedAt: string;
  updatedAt: string;
}

export interface CuratedPluginCatalogItem {
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: InstalledPlugin['category'];
  capabilities: string[];
}

export interface RepoStudyInsightRecord {
  id: string;
  category: 'best_practice' | 'architecture' | 'lesson' | 'security';
  title: string;
  detail: string;
  evidencePaths: string[];
  confidence: number;
  ingestedMemoryId?: string;
}

export interface RepoStudyReportRecord {
  id: string;
  projectId?: string;
  repositoryId?: string;
  repoLabel: string;
  sourceUrl?: string;
  rootDir: string;
  scannedFiles: number;
  languages: Record<string, number>;
  stackSignals: string[];
  insights: RepoStudyInsightRecord[];
  aiSummary?: string;
  createdAt: string;
  createdBy: string;
}

export const BUILTIN_DYNAMIC_MODELS: ReadonlyArray<{
  id: string;
  label: string;
  provider: string;
  summary: string;
}> = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    provider: 'google-genai',
    summary: 'Primary reasoning and agentic tool-use model for complex engineering missions.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    provider: 'google-genai',
    summary: 'Low-latency synthesis model for fast iterations and inline code triage.',
  },
];

export const CURATED_MCP_CATALOG: CuratedMcpCatalogItem[] = [
  {
    slug: 'filesystem',
    name: 'Filesystem MCP',
    description: 'Scoped repository tree inspection, safe file reads, and pattern search inside the active worktree.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-filesystem .',
    category: 'code',
    tools: ['read_file', 'list_directory', 'search_files'],
  },
  {
    slug: 'github',
    name: 'GitHub MCP',
    description: 'Inspect pull requests, issues, diffs, check runs, and release metadata via GitHub API.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-github',
    category: 'ops',
    tools: ['get_pull_request', 'list_commits', 'get_issue', 'search_code'],
  },
  {
    slug: 'playwright',
    name: 'Playwright Browser MCP',
    description: 'Drive headless browser verification, inspect DOM snapshots, and capture visual evidence.',
    transport: 'stdio',
    defaultCommand: 'npx -y @playwright/mcp@latest',
    category: 'browser',
    tools: ['browser_navigate', 'browser_snapshot', 'browser_click', 'browser_take_screenshot'],
  },
  {
    slug: 'context7',
    name: 'Context7 Docs MCP',
    description: 'Fetch up-to-date framework and library documentation directly into mission context.',
    transport: 'stdio',
    defaultCommand: 'npx -y @upstash/context7-mcp',
    category: 'docs',
    tools: ['resolve-library-id', 'get-library-docs'],
  },
  {
    slug: 'memory',
    name: 'Knowledge Graph Memory MCP',
    description: 'Structured entity and relation memory graph for cross-session architectural notes.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-memory',
    category: 'memory',
    tools: ['create_entities', 'search_nodes', 'open_nodes'],
  },
];

export const CURATED_PLUGIN_CATALOG: CuratedPluginCatalogItem[] = [
  {
    slug: 'typescript-language-pack',
    name: 'TypeScript & TSX Intelligence',
    publisher: 'kepler',
    version: '1.2.0',
    description: 'Type checking, symbol hover, definition lookup, and workspace diagnostics for TS/JS projects.',
    category: 'language',
    capabilities: ['typecheck_workspace', 'symbol_hover', 'go_to_definition'],
  },
  {
    slug: 'eslint-biome-guard',
    name: 'ESLint & Biome Linter',
    publisher: 'kepler',
    version: '1.1.0',
    description: 'Static code quality rules, unused import detection, and formatting checks on edited files.',
    category: 'lint',
    capabilities: ['lint_file', 'diagnostics'],
  },
  {
    slug: 'vitest-runner',
    name: 'Vitest Continuous Test Runner',
    publisher: 'kepler',
    version: '1.0.4',
    description: 'Run targeted unit and integration tests for active files and inspect pass/fail traces.',
    category: 'testing',
    capabilities: ['run_file_tests', 'coverage_trace'],
  },
  {
    slug: 'git-lens-provenance',
    name: 'Git Blame & Worktree Diff',
    publisher: 'kepler',
    version: '1.0.2',
    description: 'Line-by-line commit provenance, worktree diff status, and branch safety inspections.',
    category: 'git',
    capabilities: ['git_blame_file', 'worktree_diff'],
  },
  {
    slug: 'owasp-secret-audit',
    name: 'Security & Secret Scanner',
    publisher: 'kepler',
    version: '1.0.0',
    description: 'Scans open files for hardcoded secrets, unsafe HTML sinks, and path traversal risks.',
    category: 'security',
    capabilities: ['security_scan_file', 'secret_guard'],
  },
];

export function filterCatalogItems<
  T extends { name?: string; slug?: string; description?: string; category?: string },
>(items: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) =>
    `${item.name ?? ''} ${item.slug ?? ''} ${item.description ?? ''} ${item.category ?? ''}`
      .toLowerCase()
      .includes(q),
  );
}

export function mapInsightCategoryToMemoryType(category: RepoStudyInsightRecord['category']): MemoryType {
  if (category === 'best_practice') return 'best_practice';
  if (category === 'lesson') return 'lesson_learned';
  if (category === 'security') return 'security_guardrail';
  return 'architecture';
}

export function dedupeNewInsightsForMemory(
  insights: RepoStudyInsightRecord[],
  existingTitles: Set<string> | string[],
): RepoStudyInsightRecord[] {
  const seen = new Set(
    (Array.isArray(existingTitles) ? existingTitles : Array.from(existingTitles)).map((t) =>
      t.trim().toLowerCase(),
    ),
  );
  const result: RepoStudyInsightRecord[] = [];
  for (const item of insights) {
    const normalized = item.title.trim().toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(item);
  }
  return result;
}

export function buildDynamicContextInjectionBlock(input: {
  skills: AgentSkill[];
  mcps: InstalledMcpServer[];
  plugins: InstalledPlugin[];
  bestPractices: MemoryEntry[];
}): string {
  const sections: string[] = [];

  if (input.skills.length > 0) {
    sections.push(
      '### Active Agent Skills\n' +
        input.skills
          .slice(0, 8)
          .map((s) => `- **${s.name}** (\`${s.slug}\`): ${s.description}\n  ${s.markdownBody.slice(0, 500)}`)
          .join('\n'),
    );
  }

  if (input.mcps.length > 0) {
    sections.push(
      '### Active MCP Servers\n' +
        input.mcps
          .slice(0, 8)
          .map(
            (m) =>
              `- **${m.name}** (${m.transport}): tools=[${m.tools.slice(0, 8).join(', ')}] — ${m.description}`,
          )
          .join('\n'),
    );
  }

  if (input.plugins.length > 0) {
    sections.push(
      '### Enabled IDE Plugins\n' +
        input.plugins
          .slice(0, 8)
          .map((p) => `- **${p.name}** (${p.category}): capabilities=[${p.capabilities.join(', ')}]`)
          .join('\n'),
    );
  }

  if (input.bestPractices.length > 0) {
    sections.push(
      '### Central Brain Best Practices & Lessons\n' +
        input.bestPractices
          .slice(0, 10)
          .map((b) => `- [${b.type}] **${b.title}**: ${b.content.slice(0, 400)}`)
          .join('\n'),
    );
  }

  return sections.join('\n\n');
}
