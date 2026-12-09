import {
  CURATED_MCP_CATALOG,
  CURATED_OFFICIAL_SKILLS_CATALOG,
  CURATED_PLUGIN_CATALOG,
  type LiveMarketplaceItem,
  type OfficialMarketSource,
} from '../../shared/storeCatalog';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const REGISTRY_CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, CacheEntry<LiveMarketplaceItem[]>>();

const TRUSTED_RAW_SKILL_PREFIXES = [
  'https://raw.githubusercontent.com/anthropics/skills/',
  'https://raw.githubusercontent.com/openai/skills/',
  'https://raw.githubusercontent.com/google-gemini/',
  'https://raw.githubusercontent.com/modelcontextprotocol/',
] as const;

function getCached(key: string): LiveMarketplaceItem[] | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key: string, value: LiveMarketplaceItem[]): void {
  cache.set(key, { expiresAt: Date.now() + REGISTRY_CACHE_TTL_MS, value });
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Kepler-Agent-Workspace/1.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function isTrustedRawSkillUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return false;
  if (trimmed.includes('..') || trimmed.includes('@')) return false;
  return TRUSTED_RAW_SKILL_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

export async function fetchTrustedRawSkillMarkdown(rawUrl: string): Promise<string | null> {
  if (!isTrustedRawSkillUrl(rawUrl)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(rawUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/plain, text/markdown',
        'User-Agent': 'Kepler-Agent-Workspace/1.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text.trim()) return null;
    return text.slice(0, 24000);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'item';
}

export async function fetchOfficialMcpRegistry(query: string, limit = 24): Promise<LiveMarketplaceItem[]> {
  const q = query.trim();
  const cacheKey = `mcp-registry:${q.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const url = new URL('https://registry.modelcontextprotocol.io/v0.1/servers');
  url.searchParams.set('limit', String(Math.min(Math.max(limit, 6), 40)));
  if (q) url.searchParams.set('search', q);

  interface McpRegistryServerDetails {
    name?: string;
    description?: string;
    version?: string;
    repository?: { url?: string };
    packages?: Array<{
      registryType?: string;
      identifier?: string;
      transport?: { type?: string };
    }>;
    remotes?: Array<{
      type?: string;
      url?: string;
    }>;
  }

  interface McpRegistryServer extends McpRegistryServerDetails {
    server?: McpRegistryServerDetails;
  }

  const payload = await fetchJsonWithTimeout<{ servers?: McpRegistryServer[] }>(url.toString(), 5500);
  if (!payload || !Array.isArray(payload.servers)) {
    return [];
  }

  const seen = new Set<string>();
  const items: LiveMarketplaceItem[] = [];
  for (const row of payload.servers) {
    const srv: McpRegistryServerDetails = row.server ?? row;
    const rawName = (srv.name ?? '').trim();
    if (!rawName) continue;
    const slug = sanitizeSlug(rawName.replace(/\//g, '-'));
    if (seen.has(slug)) continue;
    seen.add(slug);

    const npmPkg = srv.packages?.find((p) => p.registryType === 'npm' && p.identifier);
    const remote = srv.remotes?.find((r) => r.url && r.url.startsWith('https://'));
    const transport: 'http' | 'stdio' = remote ? 'http' : 'stdio';
    const command = npmPkg?.identifier ? `npx -y ${npmPkg.identifier}` : undefined;
    const endpointUrl = remote?.url;

    const parts = rawName.split('/');
    const publisher = parts.length > 1 ? parts[0] : 'mcp-registry';
    const displayName = parts.length > 1 ? parts.slice(1).join('/') : rawName;

    items.push({
      id: `live-mcp-${slug}`,
      kind: 'mcp',
      slug,
      name: displayName,
      publisher,
      version: srv.version || '1.0.0',
      description: srv.description?.trim() || 'Official Model Context Protocol server from registry.modelcontextprotocol.io.',
      source: 'mcp_market',
      category: 'mcp',
      liveFromRegistry: true,
      transport,
      command,
      endpointUrl,
      tools: [],
      docsUrl: srv.repository?.url || 'https://registry.modelcontextprotocol.io',
    });
  }

  setCached(cacheKey, items);
  return items;
}

export async function fetchOpenVsxRegistry(query: string, limit = 18): Promise<LiveMarketplaceItem[]> {
  const q = query.trim() || 'typescript';
  const cacheKey = `open-vsx:${q.toLowerCase()}:${limit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const url = new URL('https://open-vsx.org/api/-/search');
  url.searchParams.set('query', q);
  url.searchParams.set('size', String(Math.min(Math.max(limit, 6), 30)));

  interface OpenVsxExtension {
    namespace?: string;
    name?: string;
    displayName?: string;
    version?: string;
    description?: string;
    url?: string;
  }

  const payload = await fetchJsonWithTimeout<{ extensions?: OpenVsxExtension[] }>(url.toString(), 5500);
  if (!payload || !Array.isArray(payload.extensions)) {
    return [];
  }

  const items: LiveMarketplaceItem[] = [];
  for (const ext of payload.extensions) {
    const ns = (ext.namespace ?? '').trim();
    const name = (ext.name ?? '').trim();
    if (!ns || !name) continue;
    const slug = sanitizeSlug(`${ns}-${name}`);
    items.push({
      id: `live-vsx-${slug}`,
      kind: 'plugin',
      slug,
      name: (ext.displayName || name).trim(),
      publisher: ns,
      version: ext.version || '1.0.0',
      description: ext.description?.trim() || `OpenVSX extension ${ns}.${name}`,
      source: 'open_vsx',
      category: 'language',
      liveFromRegistry: true,
      capabilities: ['open_vsx_extension'],
      docsUrl: ext.url || `https://open-vsx.org/extension/${encodeURIComponent(ns)}/${encodeURIComponent(name)}`,
    });
  }

  setCached(cacheKey, items);
  return items;
}

export async function fetchOfficialGitHubSkills(
  repo: 'anthropics/skills' | 'openai/skills',
): Promise<LiveMarketplaceItem[]> {
  const cacheKey = `gh-skills:${repo}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const source: 'anthropic' | 'openai' = repo === 'anthropics/skills' ? 'anthropic' : 'openai';
  const publisher = source === 'anthropic' ? 'anthropic' : 'openai';
  const apiUrl = `https://api.github.com/repos/${repo}/contents/skills`;

  interface GitHubContentItem {
    name?: string;
    type?: string;
    html_url?: string;
  }

  const entries = await fetchJsonWithTimeout<GitHubContentItem[]>(apiUrl, 4500);
  if (!Array.isArray(entries)) return [];

  const items: LiveMarketplaceItem[] = entries
    .filter((entry) => entry.type === 'dir' && Boolean(entry.name) && !entry.name!.startsWith('.'))
    .slice(0, 18)
    .map((entry) => {
      const dirName = entry.name!;
      const slug = sanitizeSlug(`${source}-${dirName}`);
      const prettyName = dirName
        .split(/[-_]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
      return {
        id: `live-skill-${slug}`,
        kind: 'skill',
        slug,
        name: `${prettyName} (${source === 'anthropic' ? 'Anthropic' : 'OpenAI'})`,
        publisher,
        version: 'SKILL.md',
        description: `Official SKILL.md module from github.com/${repo}/tree/main/skills/${dirName}.`,
        source: 'skills_market',
        category: source,
        liveFromRegistry: true,
        tags: [source, 'skill.md', dirName],
        rawSkillUrl: `https://raw.githubusercontent.com/${repo}/main/skills/${encodeURIComponent(dirName)}/SKILL.md`,
        docsUrl: entry.html_url || `https://github.com/${repo}/tree/main/skills/${encodeURIComponent(dirName)}`,
      };
    });

  setCached(cacheKey, items);
  return items;
}

function mapPluginEcosystemToSource(ecosystem?: string): Exclude<OfficialMarketSource, 'all'> {
  if (ecosystem === 'anthropic') return 'anthropic';
  if (ecosystem === 'openai') return 'openai';
  if (ecosystem === 'google_cloud') return 'google';
  if (ecosystem === 'mcp_market') return 'mcp_market';
  return 'antigravity';
}

function buildCuratedMarketplaceItems(): LiveMarketplaceItem[] {
  const plugins: LiveMarketplaceItem[] = CURATED_PLUGIN_CATALOG.map((p) => ({
    id: `curated-plg-${p.slug}`,
    kind: 'plugin',
    slug: p.slug,
    name: p.name,
    publisher: p.publisher,
    version: p.version,
    description: p.description,
    source: mapPluginEcosystemToSource(p.ecosystem),
    category: p.category,
    liveFromRegistry: false,
    builtIn: p.builtIn,
    setupRequired: p.setupRequired,
    secretEnvVar: p.secretEnvVar,
    companionMcpSlug: p.companionMcpSlug,
    capabilities: p.capabilities,
    docsUrl: p.docsUrl,
  }));

  const mcps: LiveMarketplaceItem[] = CURATED_MCP_CATALOG.map((m) => ({
    id: `curated-mcp-${m.slug}`,
    kind: 'mcp',
    slug: m.slug,
    name: m.name,
    publisher: m.slug.includes('firebase') || m.slug.includes('gcp') || m.slug.includes('chrome')
      ? 'google'
      : 'modelcontextprotocol',
    version: 'MCP',
    description: m.description,
    source: m.slug.includes('firebase') || m.slug.includes('gcp') || m.slug.includes('chrome')
      ? 'google'
      : 'mcp_market',
    category: m.category,
    liveFromRegistry: false,
    secretEnvVar: m.secretEnvVar,
    transport: m.transport,
    command: m.defaultCommand,
    endpointUrl: m.defaultEndpointUrl,
    tools: m.tools,
    mcpAppSpec: m.mcpAppSpec,
  }));

  const skills: LiveMarketplaceItem[] = CURATED_OFFICIAL_SKILLS_CATALOG.map((s) => ({
    id: `curated-skill-${s.slug}`,
    kind: 'skill',
    slug: s.slug,
    name: s.name,
    publisher: s.publisher,
    version: 'SKILL.md',
    description: s.description,
    source: 'skills_market',
    category: s.source,
    liveFromRegistry: false,
    tags: s.tags,
    rawSkillUrl: s.rawUrl,
    markdownBody: s.markdownBody,
    docsUrl: s.docsUrl,
  }));

  return [...plugins, ...mcps, ...skills];
}

function matchesSource(item: LiveMarketplaceItem, source: OfficialMarketSource): boolean {
  if (source === 'all') return true;
  if (source === 'skills_market') return item.kind === 'skill';
  if (source === 'mcp_market') return item.kind === 'mcp' || item.source === 'mcp_market';
  if (source === 'anthropic') {
    return item.source === 'anthropic' || (item.kind === 'skill' && item.category === 'anthropic');
  }
  if (source === 'openai') {
    return item.source === 'openai' || (item.kind === 'skill' && item.category === 'openai');
  }
  if (source === 'google') {
    return (
      item.source === 'google' ||
      item.publisher === 'google' ||
      (item.kind === 'skill' && item.category === 'google')
    );
  }
  if (source === 'antigravity') {
    return (
      item.source === 'antigravity' ||
      item.publisher === 'antigravity' ||
      (item.kind === 'skill' && item.category === 'antigravity')
    );
  }
  if (source === 'open_vsx') return item.source === 'open_vsx';
  return true;
}

export async function searchUnifiedOfficialMarketplace(input: {
  source?: OfficialMarketSource;
  query?: string;
  live?: boolean;
}): Promise<{
  source: OfficialMarketSource;
  query: string;
  liveRegistryReachable: boolean;
  items: LiveMarketplaceItem[];
}> {
  const source: OfficialMarketSource = input.source ?? 'all';
  const query = (input.query ?? '').trim();
  const useLive = input.live !== false;

  const curated = buildCuratedMarketplaceItems();
  const liveBuckets: LiveMarketplaceItem[] = [];
  let liveRegistryReachable = false;

  if (useLive) {
    const tasks: Array<Promise<LiveMarketplaceItem[]>> = [];
    if (source === 'all' || source === 'mcp_market') {
      tasks.push(fetchOfficialMcpRegistry(query, 20));
    }
    if (source === 'open_vsx' || (source === 'all' && query.length >= 2)) {
      tasks.push(fetchOpenVsxRegistry(query || 'typescript', 14));
    }
    if (source === 'skills_market' || source === 'anthropic') {
      tasks.push(fetchOfficialGitHubSkills('anthropics/skills'));
    }
    if (source === 'skills_market' || source === 'openai') {
      tasks.push(fetchOfficialGitHubSkills('openai/skills'));
    }
    const settled = await Promise.allSettled(tasks);
    for (const res of settled) {
      if (res.status === 'fulfilled' && res.value.length > 0) {
        liveRegistryReachable = true;
        liveBuckets.push(...res.value);
      }
    }
  }

  const combined = [...curated, ...liveBuckets];
  const dedup = new Map<string, LiveMarketplaceItem>();
  for (const item of combined) {
    const key = `${item.kind}:${item.slug}`;
    if (!dedup.has(key)) {
      dedup.set(key, item);
    }
  }

  const qLower = query.toLowerCase();
  const filtered = Array.from(dedup.values()).filter((item) => {
    if (!matchesSource(item, source)) return false;
    if (!qLower) return true;
    const haystack = [
      item.name,
      item.slug,
      item.publisher,
      item.description,
      item.category,
      ...(item.tags ?? []),
      ...(item.tools ?? []),
      ...(item.capabilities ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(qLower);
  });

  return {
    source,
    query,
    liveRegistryReachable,
    items: filtered.slice(0, 120),
  };
}
