import type { AgentSkill, MemoryEntry, MemoryType } from './commandCenter';

export type StoreCategory = 'skills' | 'mcp' | 'plugins' | 'themes' | 'policies' | 'capabilities';

export interface CuratedMcpCatalogItem {
  slug: string;
  name: string;
  description: string;
  transport: 'http' | 'stdio';
  defaultEndpointUrl?: string;
  defaultCommand?: string;
  category: 'code' | 'data' | 'browser' | 'ops' | 'docs' | 'memory';
  tools: string[];
  secretEnvVar?: string;
}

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
  status: 'installed' | 'connected' | 'error';
  source: 'curated' | 'registry' | 'custom';
  secretEnvVar?: string;
  hasSecret?: boolean;
  lastTestedAt?: string;
  lastError?: string;
  installedAt: string;
  updatedAt: string;
}

export interface CuratedPluginCatalogItem {
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: 'language' | 'lint' | 'testing' | 'git' | 'security' | 'database' | 'api' | 'devops';
  capabilities: string[];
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

export const BUILTIN_DYNAMIC_MODELS: Array<{
  id: string;
  label: string;
  provider: 'auto' | 'gemini';
  summary: string;
}> = [
  {
    id: 'auto',
    label: 'Auto (Bench)',
    provider: 'auto',
    summary: 'Dynamic Systemone Bench routing across configured providers and active vertical rules',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    provider: 'gemini',
    summary: 'High-capability coding, architecture, and deep reasoning model',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    provider: 'gemini',
    summary: 'Low-latency model for quick checks, triage, and summaries',
  },
];

export const CURATED_MCP_CATALOG: CuratedMcpCatalogItem[] = [
  {
    slug: 'github-mcp',
    name: 'GitHub MCP Server',
    description: 'Search code, inspect pull requests, review diffs, and manage issues across repositories.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-github',
    category: 'code',
    tools: ['search_repositories', 'get_file_contents', 'create_pull_request', 'list_issues'],
    secretEnvVar: 'GITHUB_TOKEN',
  },
  {
    slug: 'filesystem-mcp',
    name: 'Workspace Filesystem MCP',
    description: 'Scoped read/write/search operations confined to the active project root.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-filesystem .',
    category: 'code',
    tools: ['read_file', 'write_file', 'list_directory', 'search_files'],
  },
  {
    slug: 'playwright-mcp',
    name: 'Playwright Browser MCP',
    description: 'Headless Chromium navigation, DOM inspection, console log capture, and visual verification.',
    transport: 'stdio',
    defaultCommand: 'npx -y @playwright/mcp@latest',
    category: 'browser',
    tools: ['browser_navigate', 'browser_snapshot', 'browser_click', 'browser_console_messages'],
  },
  {
    slug: 'postgres-mcp',
    name: 'PostgreSQL Read/Inspect MCP',
    description: 'Schema introspection, EXPLAIN ANALYZE plans, and read-only SQL verification queries.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-postgres',
    category: 'data',
    tools: ['query', 'list_tables', 'describe_table'],
    secretEnvVar: 'DATABASE_URL',
  },
  {
    slug: 'fetch-mcp',
    name: 'HTTP Fetch & Docs MCP',
    description: 'Fetch external API documentation, OpenAPI specs, and release changelogs safely.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-fetch',
    category: 'docs',
    tools: ['fetch_url', 'fetch_markdown'],
  },
  {
    slug: 'memory-graph-mcp',
    name: 'Knowledge Graph Memory MCP',
    description: 'Persistent entity and architectural relation graph across agent sessions.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-memory',
    category: 'memory',
    tools: ['create_entities', 'create_relations', 'search_nodes'],
  },
  {
    slug: 'docker-ops-mcp',
    name: 'Docker & Compose Ops MCP',
    description: 'Inspect running containers, tail service logs, and verify local service health.',
    transport: 'stdio',
    defaultCommand: 'npx -y docker-mcp',
    category: 'ops',
    tools: ['list_containers', 'container_logs', 'compose_ps'],
  },
  {
    slug: 'context7-docs-mcp',
    name: 'Context7 Library Docs MCP',
    description: 'Up-to-date framework and SDK reference docs directly injected into agent prompts.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.context7.com/mcp',
    category: 'docs',
    tools: ['resolve_library_id', 'get_library_docs'],
  },
  {
    slug: 'sequential-thinking-mcp',
    name: 'Sequential Thinking MCP',
    description: 'Structured multi-step hypothesis verification and root-cause decomposition.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-sequential-thinking',
    category: 'memory',
    tools: ['sequentialthinking'],
  },
  {
    slug: 'sentry-triage-mcp',
    name: 'Sentry Incident Triage MCP',
    description: 'Correlate production stack traces, release regressions, and error spikes.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.sentry.dev/mcp',
    category: 'ops',
    tools: ['list_issues', 'get_issue_events', 'get_release_health'],
    secretEnvVar: 'SENTRY_AUTH_TOKEN',
  },
];

export const CURATED_PLUGIN_CATALOG: CuratedPluginCatalogItem[] = [
  {
    slug: 'typescript-language-pack',
    name: 'TypeScript & React Language Pack',
    publisher: 'kepler',
    version: '1.4.0',
    description: 'Workspace symbol index, hover signatures, and strict tsconfig diagnostics.',
    category: 'language',
    capabilities: ['symbol_hover', 'go_to_definition', 'typecheck_workspace'],
  },
  {
    slug: 'vitest-runner',
    name: 'Vitest Focused Test Runner',
    publisher: 'kepler',
    version: '1.2.0',
    description: 'Run targeted unit and integration tests for the currently open file or module.',
    category: 'testing',
    capabilities: ['run_file_tests', 'coverage_summary'],
  },
  {
    slug: 'eslint-strict-guard',
    name: 'ESLint & Code Quality Guard',
    publisher: 'kepler',
    version: '1.1.0',
    description: 'Static rule enforcement for React hooks, async safety, and dead code detection.',
    category: 'lint',
    capabilities: ['lint_file', 'quick_fix'],
  },
  {
    slug: 'git-lens-provenance',
    name: 'Git Blame & Commit Provenance',
    publisher: 'kepler',
    version: '1.3.0',
    description: 'Inline line-by-line blame annotations, PR links, and commit history inspection.',
    category: 'git',
    capabilities: ['git_blame_file', 'commit_history'],
  },
  {
    slug: 'owasp-secret-scanner',
    name: 'OWASP & Secret Leak Scanner',
    publisher: 'kepler',
    version: '1.0.2',
    description: 'Detect hardcoded tokens, unsafe sinks, path traversal, and SSRF patterns before commit.',
    category: 'security',
    capabilities: ['security_scan_file', 'secret_audit'],
  },
  {
    slug: 'sql-schema-inspector',
    name: 'SQL & Drizzle Migration Inspector',
    publisher: 'kepler',
    version: '1.1.5',
    description: 'Validate parameterized queries, index coverage, and zero-downtime schema changes.',
    category: 'database',
    capabilities: ['sql_lint', 'schema_diff'],
  },
  {
    slug: 'openapi-rest-explorer',
    name: 'OpenAPI & REST Contract Explorer',
    publisher: 'kepler',
    version: '1.0.8',
    description: 'Inspect Express/Fastify routes, Zod schemas, and API response contracts.',
    category: 'api',
    capabilities: ['endpoint_catalog', 'schema_validate'],
  },
  {
    slug: 'docker-compose-companion',
    name: 'Docker & Container Companion',
    publisher: 'kepler',
    version: '1.2.1',
    description: 'Validate Dockerfiles, multi-stage builds, and local compose service health.',
    category: 'devops',
    capabilities: ['dockerfile_lint', 'compose_status'],
  },
  {
    slug: 'rust-analyzer-bridge',
    name: 'Rust Analyzer Workspace Bridge',
    publisher: 'kepler',
    version: '1.0.4',
    description: 'Cargo check diagnostics, trait resolution, and symbol jump for Rust backends.',
    category: 'language',
    capabilities: ['rust_check', 'go_to_definition'],
  },
  {
    slug: 'playwright-trace-viewer',
    name: 'Playwright QA & Trace Companion',
    publisher: 'kepler',
    version: '1.1.0',
    description: 'Attach browser screenshots, DOM snapshots, and network assertions to review artifacts.',
    category: 'testing',
    capabilities: ['browser_qa', 'visual_diff'],
  },
];

export function filterCatalogItems<
  T extends { name: string; slug: string; description: string; category?: string },
>(items: readonly T[], query: string, category?: string): T[] {
  const q = query.trim().toLowerCase();
  const cat = category?.trim().toLowerCase();
  return items.filter((item) => {
    if (cat && cat !== 'all' && item.category?.toLowerCase() !== cat) return false;
    if (!q) return true;
    return `${item.name} ${item.slug} ${item.description} ${item.category ?? ''}`.toLowerCase().includes(q);
  });
}

export function mapInsightCategoryToMemoryType(category: RepoStudyInsightRecord['category']): MemoryType {
  switch (category) {
    case 'best_practice':
      return 'best_practice';
    case 'lesson':
      return 'lesson_learned';
    case 'security':
      return 'security_guardrail';
    case 'architecture':
    default:
      return 'architecture';
  }
}

export function dedupeNewInsightsForMemory(
  insights: readonly RepoStudyInsightRecord[],
  existingTitles: Set<string>,
): RepoStudyInsightRecord[] {
  const seen = new Set(Array.from(existingTitles, (t) => t.trim().toLowerCase()));
  const result: RepoStudyInsightRecord[] = [];
  for (const ins of insights) {
    const key = ins.title.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(ins);
  }
  return result;
}

export function buildDynamicContextInjectionBlock(input: {
  skills: readonly AgentSkill[];
  mcps: readonly InstalledMcpServer[];
  plugins: readonly InstalledPlugin[];
  bestPractices: readonly MemoryEntry[];
}): string {
  const sections: string[] = [];
  if (input.skills.length > 0) {
    sections.push(
      '### Active Specialist Skills\n' +
        input.skills
          .slice(0, 8)
          .map((s) => `- **${s.name}** (\`${s.slug}\`): ${s.description}\n  ${s.markdownBody.slice(0, 400)}`)
          .join('\n'),
    );
  }
  if (input.mcps.length > 0) {
    sections.push(
      '### Connected MCP Tool Servers\n' +
        input.mcps
          .slice(0, 8)
          .map((m) => `- **${m.name}** (${m.transport}): tools=[${m.tools.slice(0, 8).join(', ')}]`)
          .join('\n'),
    );
  }
  if (input.plugins.length > 0) {
    sections.push(
      '### Active IDE Plugins\n' +
        input.plugins
          .slice(0, 8)
          .map((p) => `- **${p.name}** v${p.version}: ${p.capabilities.join(', ')}`)
          .join('\n'),
    );
  }
  if (input.bestPractices.length > 0) {
    sections.push(
      '### Repository Best Practices & Lessons Learned\n' +
        input.bestPractices
          .slice(0, 12)
          .map((m) => `- [${m.type}] **${m.title}**: ${m.content.slice(0, 320)}`)
          .join('\n'),
    );
  }
  return sections.join('\n\n');
}
