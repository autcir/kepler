import type { AgentSkill, EngineeringVertical, MemoryEntry } from './commandCenter';

export type StoreCategory = 'themes' | 'skills' | 'mcp' | 'plugins' | 'policies';

export type OfficialMarketSource =
  | 'all'
  | 'antigravity'
  | 'mcp_market'
  | 'anthropic'
  | 'openai'
  | 'google'
  | 'skills_market'
  | 'open_vsx';

export interface BuiltinDynamicModel {
  id: string;
  label: string;
  provider: string;
  summary: string;
}

export const BUILTIN_DYNAMIC_MODELS: readonly BuiltinDynamicModel[] = [
  {
    id: 'auto',
    label: 'Auto Router',
    provider: 'kepler',
    summary: 'Selects best verified route or Gemini gateway for active runtime & vertical',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    provider: 'gemini_compatible',
    summary: 'Flagship multimodal reasoning, coding & agentic tool calling',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    provider: 'gemini_compatible',
    summary: 'Low-latency coding & high-throughput repository inspection',
  },
];

export interface CuratedMcpCatalogItem {
  slug: string;
  name: string;
  description: string;
  category: 'code' | 'docs' | 'devops' | 'browser' | 'security' | 'data';
  transport: 'http' | 'stdio';
  defaultEndpointUrl?: string;
  defaultCommand?: string;
  defaultArgs?: string[];
  secretEnvVar?: string;
  tools: string[];
  mcpAppSpec?: {
    kind: string;
    uiUrl?: string;
  };
}

export interface InstalledMcpServer {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: CuratedMcpCatalogItem['category'];
  transport: 'http' | 'stdio';
  endpointUrl?: string;
  command?: string;
  args?: string[];
  secretEnvVar?: string;
  hasSecret: boolean;
  enabled: boolean;
  status: 'connected' | 'unconfigured' | 'error' | 'disabled';
  tools: string[];
  lastProbedAt?: string;
  lastError?: string;
  mcpAppSpec?: CuratedMcpCatalogItem['mcpAppSpec'];
  installedAt: string;
  updatedAt: string;
}

export interface CuratedPluginCatalogItem {
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: 'vcs' | 'devops' | 'security' | 'qa' | 'comms' | 'observability' | 'database' | 'editor';
  ecosystem?: 'antigravity' | 'mcp_market' | 'anthropic' | 'openai' | 'google_cloud';
  builtIn?: boolean;
  setupRequired?: boolean;
  secretEnvVar?: string;
  companionMcpSlug?: string;
  capabilities: string[];
  permissions?: string[];
  docsUrl?: string;
}

export interface InstalledPlugin {
  id: string;
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: CuratedPluginCatalogItem['category'];
  source: 'curated' | 'open_vsx' | 'custom' | 'builtin';
  enabled: boolean;
  configured: boolean;
  hasSecret: boolean;
  secretEnvVar?: string;
  setupRequired?: boolean;
  companionMcpSlug?: string;
  capabilities: string[];
  permissions?: string[];
  docsUrl?: string;
  lastError?: string;
  installedAt: string;
  updatedAt: string;
}

export interface CuratedOfficialSkillItem {
  slug: string;
  name: string;
  publisher: string;
  source: 'anthropic' | 'openai' | 'google' | 'antigravity';
  description: string;
  tags: string[];
  rawUrl?: string;
  markdownBody: string;
  docsUrl?: string;
}

export interface LiveMarketplaceItem {
  id: string;
  kind: 'plugin' | 'mcp' | 'skill' | 'extension';
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  source: Exclude<OfficialMarketSource, 'all'>;
  category: string;
  liveFromRegistry: boolean;
  builtIn?: boolean;
  setupRequired?: boolean;
  secretEnvVar?: string;
  companionMcpSlug?: string;
  capabilities?: string[];
  permissions?: string[];
  tags?: string[];
  tools?: string[];
  transport?: 'http' | 'stdio';
  command?: string;
  endpointUrl?: string;
  mcpAppSpec?: CuratedMcpCatalogItem['mcpAppSpec'];
  rawSkillUrl?: string;
  markdownBody?: string;
  docsUrl?: string;
}

export type JsonHookEvent =
  | 'pre_tool_call'
  | 'post_tool_call'
  | 'pre_commit'
  | 'post_turn'
  | 'on_browser_inspect';

export interface KeplerJsonHook {
  id: string;
  name: string;
  description: string;
  event: JsonHookEvent;
  matcher: string;
  actionType: 'log' | 'require_approval' | 'block' | 'webhook';
  commandOrUrl?: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RepoStudyInsightRecord {
  id: string;
  category: 'architecture' | 'convention' | 'risk' | 'dependency' | 'lesson';
  title: string;
  detail: string;
  fileRefs: string[];
}

export interface RepoStudyReportRecord {
  id: string;
  projectId?: string;
  repositoryId?: string;
  repoFullName: string;
  summary: string;
  stack: string[];
  insights: RepoStudyInsightRecord[];
  ingestedMemoryIds: string[];
  createdAt: string;
}

export interface ChromeDevToolsMcpStatus {
  available: boolean;
  mode: 'mcp_stdio' | 'http_fetch_fallback' | 'unavailable';
  serverName?: string;
  detail: string;
}

export interface LiveBrowserInspectResult {
  url: string;
  ok: boolean;
  statusCode?: number;
  title?: string;
  description?: string;
  headings?: string[];
  linksCount?: number;
  consoleErrors?: string[];
  seoChecks?: Array<{ label: string; passed: boolean; detail: string }>;
  durationMs: number;
  inspectedAt: string;
}

export interface SwarmSubagentProgress {
  key: string;
  title: string;
  role: string;
  verticalCode: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  summary?: string;
  startedAt: string;
  finishedAt?: string;
}

export interface SwarmBoardMessage {
  id: string;
  from: string;
  to: string;
  topic: string;
  content: string;
  timestamp: string;
}

export const CURATED_MCP_CATALOG: CuratedMcpCatalogItem[] = [
  {
    slug: 'github-mcp',
    name: 'GitHub MCP',
    description: 'Inspect pull requests, branches, issues, and workflow runs over Model Context Protocol.',
    category: 'code',
    transport: 'http',
    defaultEndpointUrl: 'https://api.githubcopilot.com/mcp/',
    secretEnvVar: 'GITHUB_TOKEN',
    tools: ['get_pull_request', 'list_commits', 'get_file_contents', 'create_issue_comment'],
  },
  {
    slug: 'context7-docs',
    name: 'Context7 Docs MCP',
    description: 'Retrieve up-to-date framework and SDK documentation directly into agent context.',
    category: 'docs',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.context7.com/mcp',
    tools: ['resolve_library_id', 'get_library_docs'],
  },
  {
    slug: 'chrome-devtools-mcp',
    name: 'Chrome DevTools MCP',
    description: 'Inspect DOM, console logs, network requests, and performance traces on live previews.',
    category: 'browser',
    transport: 'stdio',
    defaultCommand: 'npx',
    defaultArgs: ['-y', 'chrome-devtools-mcp@latest'],
    tools: ['navigate_page', 'take_snapshot', 'list_console_messages', 'list_network_requests'],
  },
  {
    slug: 'playwright-mcp',
    name: 'Playwright MCP',
    description: 'Run headless browser flows, accessibility checks, and layout screenshots.',
    category: 'browser',
    transport: 'stdio',
    defaultCommand: 'npx',
    defaultArgs: ['-y', '@playwright/mcp@latest'],
    tools: ['browser_navigate', 'browser_snapshot', 'browser_click', 'browser_take_screenshot'],
  },
  {
    slug: 'postgres-mcp',
    name: 'PostgreSQL Read-Only MCP',
    description: 'Inspect database schemas, explain query plans, and verify migration safety.',
    category: 'data',
    transport: 'stdio',
    defaultCommand: 'npx',
    defaultArgs: ['-y', '@modelcontextprotocol/server-postgres'],
    secretEnvVar: 'DATABASE_URL',
    tools: ['query', 'list_tables', 'describe_table'],
  },
  {
    slug: 'semgrep-security',
    name: 'Semgrep SAST MCP',
    description: 'Run static analysis security rules and OWASP checks inside isolated worktrees.',
    category: 'security',
    transport: 'stdio',
    defaultCommand: 'semgrep',
    defaultArgs: ['mcp'],
    tools: ['security_check', 'scan_files'],
  },
];

export const CURATED_PLUGIN_CATALOG: CuratedPluginCatalogItem[] = [
  {
    slug: 'kepler-workspace-tools',
    name: 'Kepler Workspace Quality Gate',
    publisher: 'kepler',
    version: '1.0.0',
    description: 'Runs repository typecheck, lint, test suites, and build checks from the command center.',
    category: 'qa',
    ecosystem: 'antigravity',
    builtIn: true,
    setupRequired: false,
    capabilities: ['typecheck_workspace', 'run_file_tests', 'lint_workspace', 'build_workspace'],
    permissions: ['workspace:read', 'process:test_runner'],
  },
  {
    slug: 'github-engineering',
    name: 'GitHub Pull Requests & CI',
    publisher: 'github',
    version: '2.4.0',
    description: 'Connect repositories, sync PRs/issues/CI workflow runs, and attach commit evidence.',
    category: 'vcs',
    ecosystem: 'mcp_market',
    setupRequired: true,
    secretEnvVar: 'GITHUB_TOKEN',
    companionMcpSlug: 'github-mcp',
    capabilities: ['repo_sync', 'pr_review', 'ci_status', 'branch_worktree'],
    permissions: ['repo:read', 'pull_requests:read_write', 'checks:read'],
    docsUrl: 'https://docs.github.com/en/rest',
  },
  {
    slug: 'anthropic-claude-code',
    name: 'Claude Code CLI Bridge',
    publisher: 'anthropic',
    version: '1.8.0',
    description: 'Orchestrate Claude Code sessions via Herdr with MCP config injection and session resume.',
    category: 'editor',
    ecosystem: 'anthropic',
    setupRequired: true,
    secretEnvVar: 'ANTHROPIC_API_KEY',
    capabilities: ['session_resume', 'mcp_injection', 'multi_file_diff'],
    permissions: ['cli:claude', 'worktree:read_write'],
    docsUrl: 'https://docs.anthropic.com/en/docs/claude-code/overview',
  },
  {
    slug: 'openai-codex-cli',
    name: 'OpenAI Codex CLI Bridge',
    publisher: 'openai',
    version: '1.5.0',
    description: 'Run sandboxed Codex CLI coding tasks with model routing and patch review.',
    category: 'editor',
    ecosystem: 'openai',
    setupRequired: true,
    secretEnvVar: 'OPENAI_API_KEY',
    capabilities: ['sandbox_exec', 'session_resume', 'patch_generation'],
    permissions: ['cli:codex', 'worktree:read_write'],
  },
  {
    slug: 'google-gemini-cli',
    name: 'Google Gemini CLI & Gateway',
    publisher: 'google',
    version: '1.4.0',
    description: 'Long-context repository reasoning, multimodal diff inspection, and Gemini API gateway.',
    category: 'editor',
    ecosystem: 'google_cloud',
    setupRequired: true,
    secretEnvVar: 'GEMINI_API_KEY',
    capabilities: ['long_context', 'tool_calling', 'multimodal_qa'],
    permissions: ['api:gemini', 'cli:gemini'],
    docsUrl: 'https://ai.google.dev/',
  },
  {
    slug: 'chrome-devtools-qa',
    name: 'Chrome DevTools Live QA',
    publisher: 'google',
    version: '1.2.0',
    description: 'Inspect live preview DOM, console errors, and SEO metadata in the embedded browser.',
    category: 'qa',
    ecosystem: 'google_cloud',
    setupRequired: false,
    companionMcpSlug: 'chrome-devtools-mcp',
    capabilities: ['dom_inspect', 'console_capture', 'seo_audit'],
    permissions: ['browser:localhost_preview'],
  },
  {
    slug: 'slack-incident-ops',
    name: 'Slack Incident & Alerting',
    publisher: 'slack',
    version: '1.1.0',
    description: 'Deliver high-risk approval notifications, Sev-1 alerts, and Herdr blocked signals to Slack.',
    category: 'comms',
    ecosystem: 'antigravity',
    setupRequired: true,
    secretEnvVar: 'SLACK_WEBHOOK_URL',
    capabilities: ['alert_webhook', 'approval_notify'],
    permissions: ['network:webhook_outbound'],
  },
  {
    slug: 'otel-telemetry-sink',
    name: 'OpenTelemetry Trace Exporter',
    publisher: 'kepler',
    version: '1.0.0',
    description: 'Export LLM turn latency, governor decisions, and daemon cycle spans to OTLP collectors.',
    category: 'observability',
    ecosystem: 'antigravity',
    setupRequired: true,
    secretEnvVar: 'OTEL_EXPORTER_OTLP_ENDPOINT',
    capabilities: ['otlp_traces', 'latency_metrics'],
    permissions: ['telemetry:export'],
  },
];

export const CURATED_OFFICIAL_SKILLS_CATALOG: CuratedOfficialSkillItem[] = [
  {
    slug: 'anthropic-frontend-design',
    name: 'Frontend Design Craft',
    publisher: 'anthropics',
    source: 'anthropic',
    description: 'Design system discipline, clear visual hierarchy, and non-generic component styling.',
    tags: ['frontend', 'design-system', 'css'],
    markdownBody: '# Frontend Design Craft\n\nEnforce cohesive design tokens, compact density, and crisp interactive states.',
    docsUrl: 'https://github.com/anthropics/skills',
  },
  {
    slug: 'openai-code-review',
    name: 'Independent Code Review',
    publisher: 'openai',
    source: 'openai',
    description: 'Structured correctness, regression, and boundary-condition review before merge.',
    tags: ['review', 'testing', 'contracts'],
    markdownBody: '# Independent Code Review\n\nVerify changed contracts against all callers, edge cases, and test assertions.',
    docsUrl: 'https://github.com/openai/skills',
  },
  {
    slug: 'google-gemini-tool-use',
    name: 'Gemini Structured Tool Calling',
    publisher: 'google',
    source: 'google',
    description: 'Best practices for reliable function declarations and grounded codebase edits.',
    tags: ['gemini', 'agents', 'tools'],
    markdownBody: '# Gemini Structured Tool Calling\n\nUse strict schema parameters and verify file state before proposing diffs.',
    docsUrl: 'https://ai.google.dev/',
  },
];

export function filterCatalogItems<T extends { name: string; slug?: string; description: string; category?: string }>(
  items: readonly T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...items];
  return items.filter((item) =>
    `${item.name} ${item.slug ?? ''} ${item.description} ${item.category ?? ''}`.toLowerCase().includes(q),
  );
}

export function buildDynamicContextInjectionBlock(input: {
  vertical?: EngineeringVertical;
  skills: AgentSkill[];
  mcps: InstalledMcpServer[];
  plugins: InstalledPlugin[];
  memories: MemoryEntry[];
  includeBestPractices?: boolean;
}): string {
  const sections: string[] = [];
  if (input.vertical) {
    sections.push(`[Active Vertical] ${input.vertical.code} ${input.vertical.name}: ${input.vertical.mission}`);
  }
  if (input.skills.length > 0) {
    sections.push(
      `[Active Skills (${input.skills.length})]\n` +
        input.skills
          .slice(0, 6)
          .map((s) => `- ${s.name} (${s.slug}): ${s.description}`)
          .join('\n'),
    );
  }
  if (input.mcps.length > 0) {
    sections.push(
      `[Enabled MCP Servers (${input.mcps.length})]\n` +
        input.mcps
          .slice(0, 8)
          .map((m) => `- ${m.name} [${m.transport}]: tools=${m.tools.join(', ') || 'discover'}`)
          .join('\n'),
    );
  }
  if (input.plugins.length > 0) {
    sections.push(
      `[Active Plugins (${input.plugins.length})]\n` +
        input.plugins
          .slice(0, 8)
          .map((p) => `- ${p.name} (${p.category}): ${p.capabilities.join(', ')}`)
          .join('\n'),
    );
  }
  if (input.includeBestPractices !== false && input.memories.length > 0) {
    sections.push(
      `[Scoped Central Brain Memory (${input.memories.length})]\n` +
        input.memories
          .slice(0, 8)
          .map((m) => `- [${m.type}] ${m.title}: ${m.content.slice(0, 240)}`)
          .join('\n'),
    );
  }
  return sections.join('\n\n');
}
