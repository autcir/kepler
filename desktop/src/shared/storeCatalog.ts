import type { AgentSkill, MemoryEntry } from './commandCenter';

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
    label: 'Auto (Central Brain Router)',
    provider: 'kepler_router',
    summary: 'Selects the best verified model route or Gemini runtime for the active task.',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    provider: 'gemini_compatible',
    summary: 'High-capability reasoning model for planning, architecture, and codebase synthesis.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    provider: 'gemini_compatible',
    summary: 'Low-latency interactive model for quick edits, triage, and high-throughput turns.',
  },
];

export interface CuratedMcpCatalogItem {
  slug: string;
  name: string;
  category: 'code' | 'browser' | 'data' | 'cloud' | 'ops' | 'general';
  description: string;
  transport: 'stdio' | 'http';
  defaultCommand?: string;
  defaultEndpointUrl?: string;
  secretEnvVar?: string;
  tools: string[];
  mcpAppSpec?: string;
}

export const CURATED_MCP_CATALOG: readonly CuratedMcpCatalogItem[] = [
  {
    slug: 'chrome-devtools-mcp',
    name: 'Chrome DevTools MCP',
    category: 'browser',
    description: 'Live browser navigation, DOM snapshots, console logs, and network inspection for visual QA.',
    transport: 'stdio',
    defaultCommand: 'npx -y chrome-devtools-mcp@latest',
    tools: ['navigate_page', 'take_snapshot', 'take_screenshot', 'list_console_messages', 'list_network_requests'],
  },
  {
    slug: 'github-mcp',
    name: 'GitHub MCP',
    category: 'code',
    description: 'Repository trees, pull request diffs, issues, and CI workflow status via GitHub API.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-github',
    secretEnvVar: 'GITHUB_PERSONAL_ACCESS_TOKEN',
    tools: ['get_file_contents', 'list_pull_requests', 'create_pull_request', 'list_issues'],
  },
  {
    slug: 'filesystem-mcp',
    name: 'Filesystem Workspace MCP',
    category: 'code',
    description: 'Sandboxed local workspace file inspection and search restricted to allowed directories.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-filesystem .',
    tools: ['read_file', 'list_directory', 'search_files'],
  },
  {
    slug: 'postgres-mcp',
    name: 'PostgreSQL Read-Only MCP',
    category: 'data',
    description: 'Inspect schema metadata and run bounded read-only queries against PostgreSQL databases.',
    transport: 'stdio',
    defaultCommand: 'npx -y @modelcontextprotocol/server-postgres',
    secretEnvVar: 'POSTGRES_URL',
    tools: ['query', 'list_tables', 'describe_table'],
  },
  {
    slug: 'firebase-mcp',
    name: 'Firebase MCP',
    category: 'cloud',
    description: 'Manage Firestore collections, security rules diagnostics, and Firebase Auth state.',
    transport: 'stdio',
    defaultCommand: 'npx -y firebase-tools@latest experimental:mcp',
    tools: ['firestore_get', 'firestore_query', 'auth_get_user'],
  },
];

export interface CuratedPluginCatalogItem {
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: 'code' | 'security' | 'browser' | 'cloud' | 'devops' | 'design';
  ecosystem: 'antigravity' | 'anthropic' | 'openai' | 'google_cloud' | 'mcp_market';
  builtIn?: boolean;
  setupRequired?: boolean;
  secretEnvVar?: string;
  companionMcpSlug?: string;
  capabilities: string[];
  docsUrl?: string;
}

export const CURATED_PLUGIN_CATALOG: readonly CuratedPluginCatalogItem[] = [
  {
    slug: 'typescript-code-intel',
    name: 'TypeScript & Workspace Code Intel',
    publisher: 'Kepler Core',
    version: '1.2.0',
    description: 'Runs workspace typechecking, symbol definitions, lint diagnostics, and targeted Vitest execution.',
    category: 'code',
    ecosystem: 'antigravity',
    builtIn: true,
    capabilities: ['typecheck_workspace', 'lint_file', 'run_file_tests', 'git_blame_file'],
  },
  {
    slug: 'security-sast-guard',
    name: 'Zero-Trust Security & Secret Guard',
    publisher: 'Kepler Core',
    version: '1.1.0',
    description: 'Scans source files for SSRF sinks, hardcoded credentials, path traversal, and RBAC gaps.',
    category: 'security',
    ecosystem: 'antigravity',
    builtIn: true,
    capabilities: ['security_scan_file', 'secret_redaction', 'policy_gate'],
  },
  {
    slug: 'chrome-devtools-bridge',
    name: 'Live Browser & DOM Verifier',
    publisher: 'Google Chrome DevTools',
    version: '1.0.4',
    description: 'Connects live page audits, accessibility tree snapshots, and console inspection to Kepler sessions.',
    category: 'browser',
    ecosystem: 'google_cloud',
    companionMcpSlug: 'chrome-devtools-mcp',
    capabilities: ['browser_inspect', 'dom_snapshot', 'seo_audit'],
    docsUrl: 'https://developer.chrome.com/docs/devtools',
  },
  {
    slug: 'anthropic-claude-skills',
    name: 'Claude Code Workspace Bridge',
    publisher: 'Anthropic',
    version: '1.0.0',
    description: 'Integrates Claude Code session conventions, SKILL.md modules, and MCP configuration handoff.',
    category: 'code',
    ecosystem: 'anthropic',
    setupRequired: true,
    secretEnvVar: 'ANTHROPIC_API_KEY',
    capabilities: ['cli_session_resume', 'skill_md', 'mcp_handoff'],
    docsUrl: 'https://docs.anthropic.com',
  },
  {
    slug: 'openai-codex-bridge',
    name: 'Codex Sandbox & Eval Bridge',
    publisher: 'OpenAI',
    version: '1.0.0',
    description: 'Configures OpenAI/Codex compatible execution defaults, sandbox profile, and verification hooks.',
    category: 'devops',
    ecosystem: 'openai',
    setupRequired: true,
    secretEnvVar: 'OPENAI_API_KEY',
    capabilities: ['codex_sandbox', 'patch_generation'],
    docsUrl: 'https://platform.openai.com/docs',
  },
];

export interface CuratedOfficialSkillItem {
  slug: string;
  name: string;
  publisher: string;
  source: string;
  description: string;
  tags: string[];
  rawUrl?: string;
  markdownBody: string;
  docsUrl?: string;
}

export const CURATED_OFFICIAL_SKILLS_CATALOG: readonly CuratedOfficialSkillItem[] = [
  {
    slug: 'kepler-architect-review',
    name: 'Kepler Architecture & Contract Review',
    publisher: 'Kepler Official',
    source: 'antigravity',
    description: 'Audits API contracts, RBAC permissions, and module boundaries before approving multi-file edits.',
    tags: ['architecture', 'rbac', 'contracts'],
    markdownBody:
      '# Kepler Architecture Review\n\n- Verify server-side RBAC on every mutating endpoint.\n- Keep shared TypeScript contracts strictly synchronized across server and renderer.',
  },
  {
    slug: 'anthropic-frontend-design',
    name: 'Frontend Interface Engineering (SKILL.md)',
    publisher: 'Anthropic Skills',
    source: 'anthropic',
    description: 'Enforces responsive grid discipline, WCAG contrast verification, and consistent component design tokens.',
    tags: ['anthropic', 'frontend', 'ui'],
    rawUrl: 'https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md',
    markdownBody:
      '# Frontend Interface Engineering\n\n- Maintain cohesive spacing, contrast >= 4.5:1, and zero horizontal overflow across desktop and mobile.',
    docsUrl: 'https://github.com/anthropics/skills',
  },
  {
    slug: 'openai-security-audit',
    name: 'API & Dependency Security Audit (SKILL.md)',
    publisher: 'OpenAI Skills',
    source: 'openai',
    description: 'Checks outbound HTTP calls for SSRF, input sanitization, and tamper-evident audit logging.',
    tags: ['openai', 'security', 'ssrf'],
    markdownBody:
      '# Security Audit\n\n- Validate external URLs against private IP ranges and cloud metadata endpoints.\n- Never echo raw secrets in errors or audit trails.',
    docsUrl: 'https://github.com/openai/skills',
  },
];

export interface InstalledMcpServer {
  id: string;
  slug: string;
  name: string;
  category: 'code' | 'browser' | 'data' | 'cloud' | 'ops' | 'general';
  description: string;
  transport: 'stdio' | 'http';
  command?: string;
  endpointUrl?: string;
  tools: string[];
  enabled: boolean;
  source: 'curated' | 'registry' | 'official_market' | 'custom';
  status?: 'connected' | 'unconfigured' | 'unverified' | 'error' | 'ready' | 'missing' | 'disabled';
  hasSecret?: boolean;
  secretEnvVar?: string;
  sealedSecret?: string;
  lastTestedAt?: string;
  lastLatencyMs?: number;
  lastError?: string;
  mcpAppSpec?: string;
  installedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface InstalledPlugin {
  id: string;
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: string;
  source: 'curated' | 'official_market' | 'custom';
  capabilities: string[];
  enabled: boolean;
  builtIn?: boolean;
  setupRequired?: boolean;
  hasSecret: boolean;
  secretEnvVar?: string;
  sealedSecret?: string;
  endpointUrl?: string;
  docsUrl?: string;
  status?: 'active' | 'disabled' | 'setup_required' | 'error';
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LiveMarketplaceItem {
  id: string;
  kind: 'plugin' | 'mcp' | 'skill';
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
  docsUrl?: string;
  transport?: 'http' | 'stdio';
  command?: string;
  endpointUrl?: string;
  tools?: string[];
  mcpAppSpec?: string;
  tags?: string[];
  rawSkillUrl?: string;
  markdownBody?: string;
}

export type JsonHookEvent =
  | 'on_swarm_complete'
  | 'on_browser_verify'
  | 'pre_tool_use'
  | 'post_tool_use'
  | 'PreToolUse'
  | 'PostToolUse'
  | 'BrainTurnStart'
  | 'BrainTurnComplete'
  | 'SessionStart'
  | 'SessionStop'
  | 'BrowserInspect';

export interface KeplerJsonHook {
  id: string;
  name: string;
  description?: string;
  event: JsonHookEvent;
  matcher: string;
  actionType: 'append_audit' | 'inject_note' | 'webhook_post' | 'log_audit' | 'notify' | 'webhook' | 'block';
  targetUrl?: string;
  note?: string;
  enabled: boolean;
  triggerCount: number;
  lastTriggeredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChromeDevToolsMcpStatus {
  installed: boolean;
  enabled: boolean;
  command: string;
  status: string;
  tools: string[];
  lastTestedAt?: string;
  lastError?: string;
}

export interface LiveBrowserInspectResult {
  url: string;
  finalUrl: string;
  ok: boolean;
  statusCode: number;
  statusText: string;
  latencyMs: number;
  contentType: string;
  title: string;
  metaDescription: string;
  canonicalUrl?: string;
  robotsMeta?: string;
  robotsTxtStatus?: number;
  robotsTxtAllowsAll?: boolean;
  iframeBlocked: boolean;
  framePolicyHeader?: string;
  headings: Array<{ level: 'h1' | 'h2' | 'h3'; text: string }>;
  imageAudit: {
    total: number;
    missingAlt: number;
    placeholderSuspects: string[];
  };
  linkCount: number;
  scriptCount: number;
  visibleTextPreview: string;
  issues: Array<{ severity: 'error' | 'warn' | 'info'; message: string }>;
  checkedAt: string;
  chromeMcpAvailable?: boolean;
}

export interface RepoStudyInsightRecord {
  id: string;
  title: string;
  category: 'best_practice' | 'architecture' | 'lesson' | 'security';
  summary: string;
  rule: string;
  evidencePaths: string[];
  tags: string[];
  ingestedToBrain: boolean;
  memoryId?: string;
}

export interface RepoStudyReportRecord {
  id: string;
  projectId?: string;
  repositoryId?: string;
  repoName: string;
  sourceLabel: string;
  studiedAt: string;
  fileCount: number;
  languages: Array<{ language: string; files: number }>;
  stackSignals: string[];
  insights: RepoStudyInsightRecord[];
}

export interface SwarmSubagentProgress {
  id: string;
  key?: string;
  title: string;
  role: string;
  verticalCode: string;
  cliTool?: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  summary?: string;
  verdict?: string;
  durationMs?: number;
  herdrSessionId?: string;
  startedAt?: string;
  finishedAt?: string;
  updatedAt?: string;
}

export interface SwarmBoardMessage {
  id: string;
  from?: string;
  author?: string;
  role?: string;
  verticalCode?: string;
  kind: 'status' | 'finding' | 'handoff' | 'browser_audit' | 'verdict' | 'coordinator' | 'claim';
  content?: string;
  text?: string;
  timestamp: string;
}

export function filterCatalogItems<
  T extends {
    name?: string;
    slug?: string;
    description?: string;
    category?: string;
    publisher?: string;
    tags?: string[];
    tools?: string[];
    capabilities?: string[];
  },
>(items: readonly T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...items];
  return items.filter((item) => {
    const haystack = [
      item.name ?? '',
      item.slug ?? '',
      item.description ?? '',
      item.category ?? '',
      item.publisher ?? '',
      ...(item.tags ?? []),
      ...(item.tools ?? []),
      ...(item.capabilities ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function buildDynamicContextInjectionBlock(input: {
  skills?: AgentSkill[];
  mcps?: InstalledMcpServer[];
  plugins?: InstalledPlugin[];
  bestPractices?: MemoryEntry[];
}): string {
  const sections: string[] = [];
  if (input.skills && input.skills.length > 0) {
    sections.push(
      '### Active Agent Skills\n' +
        input.skills
          .slice(0, 6)
          .map((s) => `- **${s.name}** (\`${s.slug}\`): ${s.description}\n${s.markdownBody.slice(0, 600)}`)
          .join('\n'),
    );
  }
  if (input.mcps && input.mcps.length > 0) {
    sections.push(
      '### Enabled MCP Servers\n' +
        input.mcps
          .slice(0, 8)
          .map((m) => `- **${m.name}** (${m.transport}): tools=[${m.tools.slice(0, 8).join(', ')}]`)
          .join('\n'),
    );
  }
  if (input.plugins && input.plugins.length > 0) {
    sections.push(
      '### Enabled Plugins\n' +
        input.plugins
          .slice(0, 8)
          .map((p) => `- **${p.name}**: ${p.capabilities.join(', ') || p.description}`)
          .join('\n'),
    );
  }
  if (input.bestPractices && input.bestPractices.length > 0) {
    sections.push(
      '### Workspace Best Practices & Lessons\n' +
        input.bestPractices
          .slice(0, 6)
          .map((m) => `- [${m.type}] **${m.title}**: ${m.content.slice(0, 320)}`)
          .join('\n'),
    );
  }
  return sections.join('\n\n');
}
