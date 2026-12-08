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

export type PluginCategory =
  | 'language'
  | 'lint'
  | 'testing'
  | 'git'
  | 'security'
  | 'database'
  | 'api'
  | 'devops'
  | 'orchestration'
  | 'cloud'
  | 'design'
  | 'ai'
  | 'docs';

export type PluginEcosystem = 'antigravity' | 'google_cloud' | 'cloud' | 'design' | 'devtools';

export interface CuratedPluginCatalogItem {
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: PluginCategory;
  ecosystem?: PluginEcosystem;
  builtIn?: boolean;
  setupRequired?: boolean;
  companionMcpSlug?: string;
  secretEnvVar?: string;
  setupHint?: string;
  capabilities: string[];
}

export interface InstalledPlugin {
  id: string;
  slug: string;
  name: string;
  publisher: string;
  version: string;
  description: string;
  category: PluginCategory;
  ecosystem?: PluginEcosystem;
  builtIn?: boolean;
  setupRequired?: boolean;
  companionMcpSlug?: string;
  secretEnvVar?: string;
  setupHint?: string;
  endpointUrl?: string;
  configured?: boolean;
  hasSecret?: boolean;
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
    slug: 'chrome-devtools-mcp',
    name: 'Chrome DevTools MCP',
    description: 'Reliable browser automation, live DOM tree inspection, console/network capture, and Core Web Vitals profiling.',
    transport: 'stdio',
    defaultCommand: 'npx -y chrome-devtools-mcp@latest',
    category: 'browser',
    tools: ['navigate_page', 'take_snapshot', 'take_screenshot', 'list_console_messages', 'list_network_requests'],
  },
  {
    slug: 'firebase-mcp',
    name: 'Firebase Official MCP',
    description: 'Prototype, deploy, and inspect Firestore security rules, Auth users, Hosting, and Cloud Functions.',
    transport: 'stdio',
    defaultCommand: 'npx -y firebase-tools@latest experimental:mcp',
    category: 'ops',
    tools: ['firestore_get_rules', 'firestore_query', 'auth_get_user', 'firebase_deploy_preview'],
    secretEnvVar: 'FIREBASE_TOKEN',
  },
  {
    slug: 'gcp-mcp',
    name: 'Google Cloud Developer MCP',
    description: 'Cloud Run revisions, IAM posture checks, Cloud Logging queries, and GKE cluster diagnostics.',
    transport: 'stdio',
    defaultCommand: 'npx -y @google-cloud/mcp@latest',
    category: 'ops',
    tools: ['cloud_run_list', 'cloud_logs_query', 'iam_policy_audit', 'cloudsql_instances'],
    secretEnvVar: 'GOOGLE_APPLICATION_CREDENTIALS',
  },
  {
    slug: 'cloudflare-mcp',
    name: 'Cloudflare Workers & Edge MCP',
    description: 'Build, deploy, and inspect Cloudflare Workers, KV, D1 SQL, R2 buckets, and Pages routes.',
    transport: 'http',
    defaultEndpointUrl: 'https://bindings.mcp.cloudflare.com/mcp',
    category: 'ops',
    tools: ['workers_list', 'd1_query', 'kv_list', 'r2_buckets'],
    secretEnvVar: 'CLOUDFLARE_API_TOKEN',
  },
  {
    slug: 'figma-mcp',
    name: 'Figma Design Context MCP',
    description: 'Turn Figma frames, components, and CSS design tokens directly into clean responsive code.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.figma.com/mcp',
    category: 'docs',
    tools: ['get_figma_data', 'get_design_tokens', 'download_figma_images'],
    secretEnvVar: 'FIGMA_ACCESS_TOKEN',
  },
  {
    slug: 'stripe-mcp',
    name: 'Stripe Payments & Billing MCP',
    description: 'Manage testmode/live customers, subscriptions, prices, invoices, and webhook payloads safely.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.stripe.com',
    category: 'ops',
    tools: ['list_customers', 'list_subscriptions', 'create_payment_link', 'list_invoices'],
    secretEnvVar: 'STRIPE_SECRET_KEY',
  },
  {
    slug: 'supabase-mcp',
    name: 'Supabase Postgres & Auth MCP',
    description: 'Query Supabase tables, inspect RLS policies, generate TypeScript types, and manage edge functions.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.supabase.com/mcp',
    category: 'data',
    tools: ['execute_sql', 'list_tables', 'get_logs', 'deploy_edge_function'],
    secretEnvVar: 'SUPABASE_ACCESS_TOKEN',
  },
  {
    slug: 'vercel-mcp',
    name: 'Vercel Cloud & Deployments MCP',
    description: 'Inspect Vercel deployments, build logs, preview URLs, and environment variables.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.vercel.com',
    category: 'ops',
    tools: ['list_deployments', 'get_deployment_logs', 'list_projects'],
    secretEnvVar: 'VERCEL_TOKEN',
  },
  {
    slug: 'aws-mcp',
    name: 'AWS Cloud Control & Docs MCP',
    description: 'Query AWS resource posture, CloudWatch metrics, ECS/Lambda logs, and official IAM documentation.',
    transport: 'stdio',
    defaultCommand: 'npx -y @aws/mcp-server',
    category: 'ops',
    tools: ['aws_search_docs', 'aws_cloudwatch_logs', 'aws_resource_describe'],
    secretEnvVar: 'AWS_ACCESS_KEY_ID',
  },
  {
    slug: 'linear-mcp',
    name: 'Linear Issues & Roadmap MCP',
    description: 'Create, triage, and link agent execution runs with Linear engineering issues and cycles.',
    transport: 'http',
    defaultEndpointUrl: 'https://mcp.linear.app/mcp',
    category: 'code',
    tools: ['list_issues', 'create_issue', 'update_issue', 'list_cycles'],
    secretEnvVar: 'LINEAR_API_KEY',
  },
  {
    slug: 'n8n-mcp',
    name: 'n8n Workflow Automation MCP',
    description: 'Build, test, validate, and trigger n8n workflow graphs directly from agent missions.',
    transport: 'stdio',
    defaultCommand: 'npx -y n8n-mcp',
    category: 'ops',
    tools: ['list_workflows', 'execute_workflow', 'validate_node_config'],
    secretEnvVar: 'N8N_API_KEY',
  },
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
    slug: 'swarm',
    name: 'Swarm',
    publisher: 'antigravity',
    version: '2.0.0',
    description: 'Unlock the power of agent swarms with parallel specialist workers, cross-agent critics, and consensus walkthroughs.',
    category: 'orchestration',
    ecosystem: 'antigravity',
    builtIn: true,
    capabilities: ['parallel_fanout', 'cross_agent_critic', 'swarm_merge', 'browser_qa'],
  },
  {
    slug: 'aaa-ui-studio',
    name: 'AAA UI Studio',
    publisher: 'antigravity',
    version: '1.8.0',
    description: 'Global AAA frontend craftsmanship constitution, WCAG contrast guards, responsive layouts, and motion discipline.',
    category: 'design',
    ecosystem: 'antigravity',
    builtIn: true,
    capabilities: ['design_constitution', 'wcag_contrast_audit', 'layout_polish', 'browser_qa'],
  },
  {
    slug: 'chrome-devtools',
    name: 'Chrome DevTools',
    publisher: 'google',
    version: '1.5.0',
    description: 'Reliable browser automation, in-depth DOM inspection, console/network trace capture, and visual verification.',
    category: 'testing',
    ecosystem: 'antigravity',
    builtIn: true,
    companionMcpSlug: 'chrome-devtools-mcp',
    capabilities: ['dom_inspect', 'console_network_trace', 'perf_trace', 'browser_qa'],
  },
  {
    slug: 'cloudflare',
    name: 'Cloudflare',
    publisher: 'cloudflare',
    version: '1.4.2',
    description: 'Build, deploy and manage applications across Cloudflare Workers, D1, R2, KV, and Pages.',
    category: 'cloud',
    ecosystem: 'cloud',
    setupRequired: true,
    companionMcpSlug: 'cloudflare-mcp',
    secretEnvVar: 'CLOUDFLARE_API_TOKEN',
    setupHint: 'Add CLOUDFLARE_API_TOKEN to connect Cloudflare Workers, D1, and Pages.',
    capabilities: ['workers_deploy', 'd1_sql', 'r2_storage', 'edge_logs'],
  },
  {
    slug: 'elephant-goldfish-model',
    name: 'Elephant-Goldfish Model',
    publisher: 'antigravity',
    version: '1.2.0',
    description: 'Develop ideas with context retention across long-horizon architectural memory and fast working turns.',
    category: 'ai',
    ecosystem: 'antigravity',
    builtIn: true,
    capabilities: ['long_horizon_memory', 'fast_working_context', 'context_compaction'],
  },
  {
    slug: 'figma',
    name: 'Figma',
    publisher: 'figma',
    version: '1.6.0',
    description: 'Turn Figma designs, design system tokens, and component frames directly into production UI code.',
    category: 'design',
    ecosystem: 'design',
    setupRequired: true,
    companionMcpSlug: 'figma-mcp',
    secretEnvVar: 'FIGMA_ACCESS_TOKEN',
    setupHint: 'Add FIGMA_ACCESS_TOKEN in AES-256-GCM vault to inspect Figma files and design tokens.',
    capabilities: ['figma_to_code', 'token_sync', 'frame_inspect'],
  },
  {
    slug: 'firebase',
    name: 'Firebase',
    publisher: 'google',
    version: '2.1.0',
    description: 'Prototype, build & run modern apps with Firestore security rules, Auth, Cloud Functions, and Hosting.',
    category: 'cloud',
    ecosystem: 'google_cloud',
    companionMcpSlug: 'firebase-mcp',
    secretEnvVar: 'FIREBASE_TOKEN',
    setupHint: 'Configure FIREBASE_TOKEN for automated Firestore rules deploy and Auth checks.',
    capabilities: ['firestore_rules', 'firebase_auth', 'hosting_deploy'],
  },
  {
    slug: 'gemini-api',
    name: 'Gemini API',
    publisher: 'google',
    version: '2.5.0',
    description: 'Build applications and shell workflows powered by Gemini 4 Hydrogen, multimodal vision, and structured outputs.',
    category: 'ai',
    ecosystem: 'google_cloud',
    builtIn: true,
    capabilities: ['gemini_streaming', 'multimodal_vision', 'function_calling'],
  },
  {
    slug: 'google-cloud-developer',
    name: 'Google Cloud Developer',
    publisher: 'google',
    version: '2.0.1',
    description: 'Google Cloud guidance for Cloud Run, Cloud SQL, IAM hardening, Artifact Registry, and Cloud Logging.',
    category: 'cloud',
    ecosystem: 'google_cloud',
    companionMcpSlug: 'gcp-mcp',
    secretEnvVar: 'GOOGLE_APPLICATION_CREDENTIALS',
    setupHint: 'Connect Cloud MCP or ADC credentials for live GCP Cloud Run & Cloud SQL introspection.',
    capabilities: ['cloud_run', 'cloudsql_inspect', 'iam_audit', 'cloud_logging'],
  },
  {
    slug: 'google-developer-knowledge',
    name: 'Google Developer Knowledge',
    publisher: 'google',
    version: '1.3.0',
    description: 'Search and retrieve official Google Developer, Web Platform, Android, and Cloud documentation live.',
    category: 'docs',
    ecosystem: 'google_cloud',
    builtIn: true,
    capabilities: ['official_docs_grounding', 'api_migration_check'],
  },
  {
    slug: 'google-health-developer',
    name: 'Google Health Developer',
    publisher: 'google',
    version: '1.1.0',
    description: 'Search and retrieve official FHIR, Health Connect, and compliant clinical API developer guidance.',
    category: 'docs',
    ecosystem: 'google_cloud',
    builtIn: true,
    capabilities: ['fhir_schemas', 'health_connect_docs'],
  },
  {
    slug: 'mobbin',
    name: 'Mobbin',
    publisher: 'mobbin',
    version: '1.0.4',
    description: 'Give your AI agent 600,000+ real-world production mobile & web UI patterns and user flows.',
    category: 'design',
    ecosystem: 'design',
    setupRequired: true,
    secretEnvVar: 'MOBBIN_API_KEY',
    setupHint: 'Add MOBBIN_API_KEY to query verified UI flows during AAA UI design.',
    capabilities: ['ui_reference_search', 'flow_patterns'],
  },
  {
    slug: 'modern-web-guidance',
    name: 'Modern Web Guidance',
    publisher: 'antigravity',
    version: '1.4.0',
    description: 'Keep your coding agent up to date with React 19, Next.js App Router, Baseline CSS, and Core Web Vitals.',
    category: 'language',
    ecosystem: 'antigravity',
    builtIn: true,
    capabilities: ['web_baseline_audit', 'core_web_vitals', 'react_server_patterns'],
  },
  {
    slug: 'n8n',
    name: 'n8n',
    publisher: 'n8n',
    version: '1.3.0',
    description: 'Build, test, and manage n8n automation workflows, webhook triggers, and multi-step integrations.',
    category: 'devops',
    ecosystem: 'devtools',
    companionMcpSlug: 'n8n-mcp',
    secretEnvVar: 'N8N_API_KEY',
    setupHint: 'Set n8n endpoint URL and N8N_API_KEY to sync workflow drafts directly.',
    capabilities: ['workflow_webhooks', 'node_validation', 'automation_deploy'],
  },
  {
    slug: 'stripe',
    name: 'Stripe',
    publisher: 'stripe',
    version: '1.5.0',
    description: 'Accept payments and grow revenue with Stripe Checkout, Billing subscriptions, and verified webhook handlers.',
    category: 'api',
    ecosystem: 'cloud',
    setupRequired: true,
    companionMcpSlug: 'stripe-mcp',
    secretEnvVar: 'STRIPE_SECRET_KEY',
    setupHint: 'Configure STRIPE_SECRET_KEY in vault for live Stripe MCP & webhook verification.',
    capabilities: ['stripe_checkout', 'webhook_signatures', 'billing_portal'],
  },
  {
    slug: 'aws-cloud-control',
    name: 'AWS Cloud Control',
    publisher: 'aws',
    version: '1.4.0',
    description: 'Inspect AWS ECS, Lambda, S3, CloudWatch logs, and CDK/Terraform templates with least-privilege IAM checks.',
    category: 'cloud',
    ecosystem: 'cloud',
    setupRequired: true,
    companionMcpSlug: 'aws-mcp',
    secretEnvVar: 'AWS_ACCESS_KEY_ID',
    setupHint: 'Configure AWS_ACCESS_KEY_ID or connect AWS MCP server for live AWS Cloud introspection.',
    capabilities: ['cloudwatch_logs', 'iam_least_privilege', 'cdk_inspect'],
  },
  {
    slug: 'vercel',
    name: 'Vercel Deploy & Edge',
    publisher: 'vercel',
    version: '1.3.2',
    description: 'Monitor Vercel preview deployments, edge middleware, serverless logs, and domain rollbacks.',
    category: 'cloud',
    ecosystem: 'cloud',
    setupRequired: true,
    companionMcpSlug: 'vercel-mcp',
    secretEnvVar: 'VERCEL_TOKEN',
    setupHint: 'Add VERCEL_TOKEN to inspect deployments and preview environments.',
    capabilities: ['preview_deployments', 'build_logs', 'edge_config'],
  },
  {
    slug: 'supabase',
    name: 'Supabase Studio & SQL',
    publisher: 'supabase',
    version: '1.4.0',
    description: 'Manage Supabase Postgres tables, Row-Level Security policies, Auth, Storage, and Edge Functions.',
    category: 'database',
    ecosystem: 'cloud',
    setupRequired: true,
    companionMcpSlug: 'supabase-mcp',
    secretEnvVar: 'SUPABASE_ACCESS_TOKEN',
    setupHint: 'Add SUPABASE_ACCESS_TOKEN to connect Supabase MCP and RLS audits.',
    capabilities: ['rls_policy_audit', 'sql_inspect', 'edge_functions'],
  },
  {
    slug: 'neon-postgres',
    name: 'Neon Serverless Postgres',
    publisher: 'neon',
    version: '1.1.0',
    description: 'Database branching, connection pooling diagnostics, and zero-downtime Postgres migration verification.',
    category: 'database',
    ecosystem: 'cloud',
    companionMcpSlug: 'postgres-mcp',
    secretEnvVar: 'NEON_API_KEY',
    capabilities: ['db_branching', 'sql_lint', 'schema_diff'],
  },
  {
    slug: 'linear',
    name: 'Linear Issue Sync',
    publisher: 'linear',
    version: '1.2.4',
    description: 'Link Swarm missions and PRs directly to Linear issues, triage backlogs, and sync engineering status.',
    category: 'devops',
    ecosystem: 'devtools',
    setupRequired: true,
    companionMcpSlug: 'linear-mcp',
    secretEnvVar: 'LINEAR_API_KEY',
    setupHint: 'Add LINEAR_API_KEY to synchronize issues and mission cycles.',
    capabilities: ['issue_sync', 'cycle_triage'],
  },
  {
    slug: 'typescript-language-pack',
    name: 'TypeScript & React Language Pack',
    publisher: 'kepler',
    version: '1.4.0',
    description: 'Workspace symbol index, hover signatures, and strict tsconfig diagnostics.',
    category: 'language',
    ecosystem: 'devtools',
    capabilities: ['symbol_hover', 'go_to_definition', 'typecheck_workspace'],
  },
  {
    slug: 'vitest-runner',
    name: 'Vitest Focused Test Runner',
    publisher: 'kepler',
    version: '1.2.0',
    description: 'Run targeted unit and integration tests for the currently open file or module.',
    category: 'testing',
    ecosystem: 'devtools',
    capabilities: ['run_file_tests', 'coverage_summary'],
  },
  {
    slug: 'eslint-strict-guard',
    name: 'ESLint & Code Quality Guard',
    publisher: 'kepler',
    version: '1.1.0',
    description: 'Static rule enforcement for React hooks, async safety, and dead code detection.',
    category: 'lint',
    ecosystem: 'devtools',
    capabilities: ['lint_file', 'quick_fix'],
  },
  {
    slug: 'git-lens-provenance',
    name: 'Git Blame & Commit Provenance',
    publisher: 'kepler',
    version: '1.3.0',
    description: 'Inline line-by-line blame annotations, PR links, and commit history inspection.',
    category: 'git',
    ecosystem: 'devtools',
    capabilities: ['git_blame_file', 'commit_history'],
  },
  {
    slug: 'owasp-secret-scanner',
    name: 'OWASP & Secret Leak Scanner',
    publisher: 'kepler',
    version: '1.0.2',
    description: 'Detect hardcoded tokens, unsafe sinks, path traversal, and SSRF patterns before commit.',
    category: 'security',
    ecosystem: 'devtools',
    capabilities: ['security_scan_file', 'secret_audit'],
  },
  {
    slug: 'sql-schema-inspector',
    name: 'SQL & Drizzle Migration Inspector',
    publisher: 'kepler',
    version: '1.1.5',
    description: 'Validate parameterized queries, index coverage, and zero-downtime schema changes.',
    category: 'database',
    ecosystem: 'devtools',
    capabilities: ['sql_lint', 'schema_diff'],
  },
  {
    slug: 'openapi-rest-explorer',
    name: 'OpenAPI & REST Contract Explorer',
    publisher: 'kepler',
    version: '1.0.8',
    description: 'Inspect Express/Fastify routes, Zod schemas, and API response contracts.',
    category: 'api',
    ecosystem: 'devtools',
    capabilities: ['endpoint_catalog', 'schema_validate'],
  },
  {
    slug: 'docker-compose-companion',
    name: 'Docker & Container Companion',
    publisher: 'kepler',
    version: '1.2.1',
    description: 'Validate Dockerfiles, multi-stage builds, and local compose service health.',
    category: 'devops',
    ecosystem: 'devtools',
    capabilities: ['dockerfile_lint', 'compose_status'],
  },
  {
    slug: 'rust-analyzer-bridge',
    name: 'Rust Analyzer Workspace Bridge',
    publisher: 'kepler',
    version: '1.0.4',
    description: 'Cargo check diagnostics, trait resolution, and symbol jump for Rust backends.',
    category: 'language',
    ecosystem: 'devtools',
    capabilities: ['rust_check', 'go_to_definition'],
  },
  {
    slug: 'playwright-trace-viewer',
    name: 'Playwright QA & Trace Companion',
    publisher: 'kepler',
    version: '1.1.0',
    description: 'Attach browser screenshots, DOM snapshots, and network assertions to review artifacts.',
    category: 'testing',
    ecosystem: 'devtools',
    companionMcpSlug: 'playwright-mcp',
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
