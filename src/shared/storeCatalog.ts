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
  status: 'installed' | 'connected' | 'error';
  hasSecret?: boolean;
  secretEnvVar?: string;
  lastTestedAt?: string;
  lastError?: string;
  source: 'curated' | 'registry' | 'custom';
  installedAt: string;
  updatedAt: string;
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

export interface CuratedPluginCatalogItem {
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: InstalledPlugin['category'];
  capabilities: string[];
}

export interface DynamicModelOption {
  id: string;
  label: string;
  provider: string;
  tier: 'fast' | 'balanced' | 'reasoning' | 'local';
  routeId?: string;
  summary: string;
}

export const BUILTIN_DYNAMIC_MODELS: readonly DynamicModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    provider: 'Google Gemini',
    tier: 'balanced',
    summary: 'Default agentic coding & multi-tool reasoning engine',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    provider: 'Google Gemini',
    tier: 'fast',
    summary: 'Low-latency iterations, quick diffs, and code explanations',
  },
];

export const CURATED_MCP_CATALOG: readonly CuratedMcpCatalogItem[] = [
  {
    slug: 'github-mcp',
    name: 'GitHub MCP',
    description: 'Inspect pull requests, issues, diffs, Actions runs, and repository code search directly from agents.',
    transport: 'http',
    defaultEndpointUrl: 'https://api.githubcopilot.com/mcp/',
    category: 'code',
    tools: ['get_pull_request', 'list_issues', 'search_code', 'get_workflow_runs', 'create_issue_comment'],
  },
  {
    slug: 'context7-docs',
    name: 'Context7 Live Docs',
    description: 'Fetches up-to-date, version-specific documentation and API references for npm, PyPI, Go, and Rust libraries.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.context7.com/mcp',
    category: 'docs',
    tools: ['resolve_library_id', 'get_library_docs'],
  },
  {
    slug: 'filesystem-workspace',
    name: 'Workspace Filesystem MCP',
    description: 'Sandboxed file tree traversal, multi-file AST grep, and atomic patch application inside attached repositories.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-filesystem .',
    category: 'code',
    tools: ['read_file', 'write_file', 'search_files', 'directory_tree'],
  },
  {
    slug: 'playwright-browser',
    name: 'Playwright Browser QA',
    description: 'Headless browser inspection, DOM assertions, console capture, and visual verification for web frontends.',
    transport: 'stdio',
    defaultCommand: 'npx -y @playwright/mcp@latest',
    category: 'browser',
    tools: ['browser_navigate', 'browser_snapshot', 'browser_click', 'browser_console_messages'],
  },
  {
    slug: 'postgres-readonly',
    name: 'PostgreSQL Schema & Query',
    description: 'Inspect relational table schemas, indexes, EXPLAIN plans, and read-only diagnostic queries safely.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-postgres',
    category: 'data',
    tools: ['list_tables', 'describe_table', 'query_readonly', 'explain_query'],
  },
  {
    slug: 'memory-knowledge-graph',
    name: 'Persistent Memory Graph',
    description: 'Entity-relation memory store for cross-session architectural invariants, team conventions, and lessons.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-memory',
    category: 'memory',
    tools: ['create_entities', 'create_relations', 'search_nodes', 'open_nodes'],
  },
  {
    slug: 'sentry-diagnostics',
    name: 'Sentry Error Diagnostics',
    description: 'Pull stack traces, release regressions, and breadcrumbs from Sentry directly into debugging sessions.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.sentry.dev/mcp',
    category: 'ops',
    tools: ['list_issues', 'get_issue_stacktrace', 'search_events'],
  },
  {
    slug: 'docker-runtime',
    name: 'Docker & Compose MCP',
    description: 'Inspect running containers, compose services, health checks, and tail container logs without leaving chat.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-docker',
    category: 'ops',
    tools: ['list_containers', 'container_logs', 'compose_status'],
  },
  {
    slug: 'linear-issues',
    name: 'Linear Engineering Tracker',
    description: 'Sync roadmap cycles, engineering issues, triage status, and link pull requests directly from agent threads.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.linear.app/mcp',
    category: 'ops',
    tools: ['list_issues', 'get_issue', 'update_issue_state', 'create_issue'],
  },
  {
    slug: 'web-fetch-docs',
    name: 'Web Fetch & Markdown Reader',
    description: 'Converts RFCs, API specs, and release changelogs into clean markdown for grounded agent reasoning.',
    transport: 'stdio',
    defaultCommand: 'uvx mcp-server-fetch',
    category: 'docs',
    tools: ['fetch_markdown', 'fetch_headers'],
  },
];

export const CURATED_PLUGIN_CATALOG: readonly CuratedPluginCatalogItem[] = [
  {
    slug: 'typescript-strict-lsp',
    name: 'TypeScript Strict LSP',
    publisher: 'kepler.dev',
    version: '2.4.0',
    description: 'Real-time type diagnostics, jump-to-definition, unused symbol hints, and strict-null verification for agents.',
    category: 'language',
    capabilities: ['typecheck', 'symbol_hover', 'refactor_imports'],
  },
  {
    slug: 'eslint-autofix-guard',
    name: 'ESLint & Biome Autofix',
    publisher: 'kepler.dev',
    version: '1.9.2',
    description: 'Enforces lint hygiene, React hook rules, and safe auto-fixes before any agent patch is accepted.',
    category: 'lint',
    capabilities: ['lint_file', 'autofix_patch', 'hook_rules'],
  },
  {
    slug: 'vitest-runner-bridge',
    name: 'Vitest & Node Test Runner',
    publisher: 'kepler.dev',
    version: '1.6.0',
    description: 'Runs targeted unit and integration test files automatically after edits and attaches pass/fail evidence.',
    category: 'testing',
    capabilities: ['run_focused_test', 'coverage_summary', 'watch_mode'],
  },
  {
    slug: 'gitlens-diff-inspector',
    name: 'GitLens Blame & Diff Studio',
    publisher: 'gitkraken.open',
    version: '15.2.0',
    description: 'Inline commit history, hunk-level blame context, and PR diff walkthroughs for code review agents.',
    category: 'git',
    capabilities: ['git_blame', 'hunk_diff', 'commit_graph'],
  },
  {
    slug: 'tailwind-token-intellisense',
    name: 'Tailwind & CSS Token Inspector',
    publisher: 'tailwindlabs.open',
    version: '4.1.0',
    description: 'Validates Tailwind v4 utility classes, design system tokens, and responsive breakpoints in frontend views.',
    category: 'language',
    capabilities: ['class_completion', 'token_audit', 'contrast_hint'],
  },
  {
    slug: 'security-sast-scanner',
    name: 'OWASP & Secret SAST Guard',
    publisher: 'kepler.security',
    version: '2.1.0',
    description: 'Detects hardcoded secrets, SSRF sinks, path traversal, and unsafe HTML injection in generated diffs.',
    category: 'security',
    capabilities: ['secret_scan', 'ssrf_check', 'xss_audit'],
  },
  {
    slug: 'sqlite-schema-explorer',
    name: 'SQLite & Drizzle Explorer',
    publisher: 'kepler.data',
    version: '1.4.1',
    description: 'Visual table browser, migration diffing, and indexed query diagnostics for SQLite and PostgreSQL schemas.',
    category: 'database',
    capabilities: ['schema_inspect', 'migration_diff', 'query_runner'],
  },
  {
    slug: 'rest-openapi-client',
    name: 'REST & OpenAPI Studio',
    publisher: 'kepler.api',
    version: '1.8.0',
    description: 'Executes HTTP route smoke tests, validates JSON response schemas, and inspects Express/OpenAPI contracts.',
    category: 'api',
    capabilities: ['http_probe', 'schema_validate', 'curl_export'],
  },
  {
    slug: 'prettier-format-on-save',
    name: 'Prettier Formatter',
    publisher: 'esbenp.open',
    version: '11.0.0',
    description: 'Consistent code formatting across TypeScript, TSX, CSS, JSON, and Markdown edits.',
    category: 'lint',
    capabilities: ['format_document', 'format_diff'],
  },
  {
    slug: 'docker-compose-toolkit',
    name: 'Docker & Container Toolkit',
    publisher: 'kepler.devops',
    version: '1.5.0',
    description: 'Dockerfile linting, multi-stage build optimization, and compose service topology checks.',
    category: 'devops',
    capabilities: ['dockerfile_lint', 'compose_validate', 'image_size_hint'],
  },
];

export function filterCatalogItems<T extends { name: string; description: string; category?: string }>(
  items: readonly T[],
  query: string,
  category = 'all',
): T[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    return `${item.name} ${item.description} ${item.category ?? ''}`.toLowerCase().includes(q);
  });
}

export function mapInsightCategoryToMemoryType(
  category: RepoStudyInsightRecord['category'],
): 'best_practice' | 'architecture' | 'lesson_learned' | 'security_guardrail' {
  if (category === 'best_practice') return 'best_practice';
  if (category === 'lesson') return 'lesson_learned';
  if (category === 'security') return 'security_guardrail';
  return 'architecture';
}

export function dedupeNewInsightsForMemory(
  insights: readonly RepoStudyInsightRecord[],
  existingTitles: ReadonlySet<string>,
): RepoStudyInsightRecord[] {
  const seen = new Set<string>(Array.from(existingTitles, (t) => t.trim().toLowerCase()));
  const out: RepoStudyInsightRecord[] = [];
  for (const insight of insights) {
    const key = insight.title.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(insight);
  }
  return out;
}

export function buildDynamicContextInjectionBlock(input: {
  skills?: Array<{ slug: string; name: string; description: string; markdownBody?: string }>;
  mcps?: Array<{ slug: string; name: string; transport: string; tools: string[]; endpointUrl?: string }>;
  plugins?: Array<{ slug: string; name: string; capabilities: string[]; description: string }>;
  bestPractices?: Array<{ type: string; title: string; content: string }>;
}): string {
  const sections: string[] = [];

  if (input.skills && input.skills.length > 0) {
    const lines = input.skills.slice(0, 8).map((s) => {
      const bodySnippet = s.markdownBody ? s.markdownBody.replace(/\s+/g, ' ').trim().slice(0, 260) : s.description;
      return `- [${s.slug}] ${s.name}: ${bodySnippet}`;
    });
    sections.push(`ACTIVE AGENT SKILLS (${input.skills.length}):\n${lines.join('\n')}`);
  }

  if (input.mcps && input.mcps.length > 0) {
    const lines = input.mcps.slice(0, 8).map((m) => {
      const toolList = m.tools.length > 0 ? m.tools.slice(0, 6).join(', ') : 'standard tools';
      return `- ${m.name} (${m.transport}): tools=[${toolList}]`;
    });
    sections.push(`ENABLED MCP SERVERS (${input.mcps.length}):\n${lines.join('\n')}`);
  }

  if (input.plugins && input.plugins.length > 0) {
    const lines = input.plugins.slice(0, 8).map((p) => {
      return `- ${p.name}: ${p.capabilities.join(', ')} — ${p.description}`;
    });
    sections.push(`ACTIVE IDE PLUGINS (${input.plugins.length}):\n${lines.join('\n')}`);
  }

  if (input.bestPractices && input.bestPractices.length > 0) {
    const lines = input.bestPractices.slice(0, 10).map((m) => {
      return `- [${m.type}] ${m.title}: ${m.content.slice(0, 260)}`;
    });
    sections.push(`REPO BEST PRACTICES & LESSONS LEARNED (${input.bestPractices.length}):\n${lines.join('\n')}`);
  }

  return sections.join('\n\n');
}
