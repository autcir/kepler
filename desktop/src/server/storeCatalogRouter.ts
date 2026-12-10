import { randomUUID } from 'node:crypto';
import express, { type Router } from 'express';
import type { AgentSkill, MemoryEntry } from '../shared/commandCenter';
import {
  CURATED_MCP_CATALOG,
  CURATED_PLUGIN_CATALOG,
  type CuratedMcpCatalogItem,
  type CuratedPluginCatalogItem,
  type InstalledMcpServer,
  type InstalledPlugin,
  type JsonHookEvent,
  type KeplerJsonHook,
  type OfficialMarketSource,
  type RepoStudyReportRecord,
} from '../shared/storeCatalog';
import {
  getChromeDevToolsMcpStatus,
  inspectLiveBrowserUrl,
  recordBrowserVerifierSubagent,
} from './execution/browserVerifier';
import { scanUntrustedSkillContent } from './governor/skillsCatalog';
import {
  fetchTrustedRawSkillMarkdown,
  isTrustedRawSkillUrl,
  searchUnifiedOfficialMarketplace,
} from './integrations/marketplaceRegistries';
import { probeMcpServer } from './integrations/mcp';
import { getMcpStdioPoolStats, probeMcpStdioServer } from './integrations/mcpStdio';
import { type AuthedRequest, nowIso, paramStr, type RouterHelpers, str, strArr } from './routerHelpers';
import { redactSecrets, sealSecret, unsealSecret, validateExternalUrl } from './security';
import type { CommandCenterStore } from './store';

export function createStoreCatalogRouter(options: {
  store: CommandCenterStore;
  requirePerm: RouterHelpers['requirePerm'];
  allowHostWorkspace: boolean;
}): Router {
  const { store, requirePerm, allowHostWorkspace } = options;
  const router = express.Router();

  // -------------------------------------------------------------------------
  // MCP Servers & Stdio Pool
  // -------------------------------------------------------------------------

  router.get('/store/mcp/pool', requirePerm('read', 'store'), (_req, res) => {
    const raw = getMcpStdioPoolStats();
    res.json({
      activeConnections: raw.activeConnections,
      maxConnections: raw.maxConnections,
      entries: raw.entries.map((entry, idx) => ({
        serverId: `stdio-${idx + 1}`,
        command: entry.command,
        toolCount: entry.cachedToolCount,
        lastUsedAt: entry.lastUsedAt,
      })),
    });
  });

  router.get('/store/mcp', requirePerm('read', 'store'), (_req, res) => {
    res.json({
      servers: store.getState().installedMcpServers,
      curatedCatalog: CURATED_MCP_CATALOG,
    });
  });

  router.post('/store/mcp', requirePerm('integrations:write', 'store'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const state = store.getState();
    const curatedSlug = str(req.body?.curatedSlug, 80);
    const curated = curatedSlug
      ? CURATED_MCP_CATALOG.find((c: CuratedMcpCatalogItem) => c.slug === curatedSlug)
      : undefined;
    const slug = (curated?.slug || str(req.body?.slug, 80) || str(req.body?.name, 80))
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug) {
      res.status(400).json({ error: 'MCP server slug or name is required.' });
      return;
    }

    const existing = state.installedMcpServers.find((s) => s.slug === slug);
    if (existing) {
      res.json({ server: existing, alreadyInstalled: true });
      return;
    }

    const transport = req.body?.transport === 'http' ? 'http' : curated?.transport ?? 'stdio';
    const command = str(req.body?.command, 260) || curated?.defaultCommand;
    const endpointUrl = str(req.body?.endpointUrl, 500) || curated?.defaultEndpointUrl;
    if (transport === 'http' && endpointUrl) {
      const check = validateExternalUrl(endpointUrl, {
        allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
      });
      if (!check.ok) {
        res.status(400).json({ error: check.error || 'Invalid MCP HTTP endpoint URL.' });
        return;
      }
    }

    const ts = nowIso();
    const server: InstalledMcpServer = {
      id: `mcp-${randomUUID().slice(0, 8)}`,
      slug,
      name: curated?.name || str(req.body?.name, 120) || slug,
      category: (curated?.category || str(req.body?.category, 30) || 'general') as InstalledMcpServer['category'],
      description: curated?.description || str(req.body?.description, 400) || 'Custom MCP server',
      transport,
      command: transport === 'stdio' ? command : undefined,
      endpointUrl: transport === 'http' ? endpointUrl : undefined,
      tools: Array.isArray(req.body?.tools) ? strArr(req.body.tools, 50, 80) : [...(curated?.tools ?? [])],
      enabled: true,
      source: curated ? 'curated' : req.body?.source === 'registry' ? 'registry' : 'custom',
      status: curated?.secretEnvVar && !process.env[curated.secretEnvVar] ? 'unconfigured' : 'ready',
      hasSecret: Boolean(curated?.secretEnvVar && process.env[curated.secretEnvVar]),
      secretEnvVar: curated?.secretEnvVar,
      mcpAppSpec: curated?.mcpAppSpec,
      createdAt: ts,
      updatedAt: ts,
    };

    state.installedMcpServers.unshift(server);
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'store_mcp:install',
      resourceType: 'mcp_server',
      resourceId: server.id,
      outcome: 'success',
      details: `Installed MCP server "${server.name}" (${server.transport})`,
    });
    store.save();
    res.status(201).json({ server });
  });

  router.patch('/store/mcp/:id', requirePerm('integrations:write', 'store'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const server = store.getState().installedMcpServers.find((s) => s.id === id);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    if (typeof req.body?.enabled === 'boolean') server.enabled = req.body.enabled;
    if (typeof req.body?.command === 'string') server.command = str(req.body.command, 260) || undefined;
    if (typeof req.body?.endpointUrl === 'string') {
      const nextUrl = str(req.body.endpointUrl, 500);
      if (nextUrl) {
        const check = validateExternalUrl(nextUrl, {
          allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
        });
        if (!check.ok) {
          res.status(400).json({ error: check.error || 'Invalid MCP endpoint URL.' });
          return;
        }
      }
      server.endpointUrl = nextUrl || undefined;
    }
    if (Array.isArray(req.body?.tools)) server.tools = strArr(req.body.tools, 60, 80);
    server.updatedAt = nowIso();
    store.save();
    res.json({ server });
  });

  router.post('/store/mcp/:id/probe', requirePerm('integrations:write', 'store'), async (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const server = store.getState().installedMcpServers.find((s) => s.id === id);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    const secret = server.sealedSecret ? unsealSecret(server.sealedSecret) : server.secretEnvVar ? process.env[server.secretEnvVar] || null : null;
    let ok = false;
    let latencyMs = 0;
    let lastError: string | undefined;

    if (server.transport === 'stdio') {
      if (!server.command) {
        lastError = 'Stdio MCP command is missing.';
      } else {
        const result = await probeMcpStdioServer(server.command, {
          secret,
          secretEnvVar: server.secretEnvVar,
        });
        ok = result.ok;
        latencyMs = result.latencyMs;
        lastError = result.error;
        if (result.tools.length > 0) server.tools = result.tools;
      }
    } else {
      const result = await probeMcpServer(server.endpointUrl, secret);
      ok = result.ok;
      latencyMs = result.latencyMs;
      lastError = result.error;
      if (result.tools && result.tools.length > 0) server.tools = result.tools;
    }

    server.lastTestedAt = nowIso();
    server.lastLatencyMs = latencyMs;
    server.lastError = ok ? undefined : redactSecrets(lastError || 'MCP probe failed');
    server.status = ok ? 'connected' : 'error';
    server.updatedAt = nowIso();
    store.save();
    res.json({ ok, server, latencyMs });
  });

  router.put('/store/mcp/:id/secret', requirePerm('integrations:write', 'store'), (req, res) => {
    const id = paramStr(req.params.id);
    const server = store.getState().installedMcpServers.find((s) => s.id === id);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    const secret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
    if (!secret) {
      res.status(400).json({ error: 'Secret value is required.' });
      return;
    }
    server.sealedSecret = sealSecret(secret);
    server.hasSecret = true;
    if (typeof req.body?.secretEnvVar === 'string' && req.body.secretEnvVar.trim()) {
      server.secretEnvVar = str(req.body.secretEnvVar, 64);
    }
    if (server.status === 'unconfigured') server.status = 'ready';
    server.updatedAt = nowIso();
    store.save();
    res.json({ ok: true, server: { ...server, sealedSecret: undefined } });
  });

  router.delete('/store/mcp/:id/secret', requirePerm('integrations:write', 'store'), (req, res) => {
    const id = paramStr(req.params.id);
    const server = store.getState().installedMcpServers.find((s) => s.id === id);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    delete server.sealedSecret;
    server.hasSecret = false;
    server.updatedAt = nowIso();
    store.save();
    res.json({ ok: true, server });
  });

  router.delete('/store/mcp/:id', requirePerm('integrations:write', 'store'), (req, res) => {
    const id = paramStr(req.params.id);
    const list = store.getState().installedMcpServers;
    const idx = list.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    list.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Plugins
  // -------------------------------------------------------------------------

  router.get('/store/plugins', requirePerm('read', 'store'), (_req, res) => {
    res.json({
      plugins: store.getState().installedPlugins,
      curatedCatalog: CURATED_PLUGIN_CATALOG,
    });
  });

  router.post('/store/plugins', requirePerm('integrations:write', 'store'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const state = store.getState();
    const curatedSlug = str(req.body?.curatedSlug, 80);
    const curated = curatedSlug
      ? CURATED_PLUGIN_CATALOG.find((c: CuratedPluginCatalogItem) => c.slug === curatedSlug)
      : undefined;
    const slug = (curated?.slug || str(req.body?.slug, 80) || str(req.body?.name, 80))
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug) {
      res.status(400).json({ error: 'Plugin slug or name is required.' });
      return;
    }
    const existing = state.installedPlugins.find((p) => p.slug === slug);
    if (existing) {
      res.json({ plugin: existing, alreadyInstalled: true });
      return;
    }

    const envHasSecret = Boolean(curated?.secretEnvVar && process.env[curated.secretEnvVar]);
    const setupRequired = Boolean(curated?.setupRequired && !envHasSecret);
    const ts = nowIso();
    const plugin: InstalledPlugin = {
      id: `plg-${randomUUID().slice(0, 8)}`,
      slug,
      name: curated?.name || str(req.body?.name, 120) || slug,
      publisher: curated?.publisher || str(req.body?.publisher, 80) || 'community',
      version: curated?.version || str(req.body?.version, 32) || '1.0.0',
      description: curated?.description || str(req.body?.description, 400) || 'Custom plugin',
      category: curated?.category || str(req.body?.category, 40) || 'code',
      source: curated ? 'curated' : req.body?.source === 'official_market' ? 'official_market' : 'custom',
      capabilities: Array.isArray(req.body?.capabilities)
        ? strArr(req.body.capabilities, 30, 80)
        : [...(curated?.capabilities ?? [])],
      enabled: true,
      builtIn: curated?.builtIn,
      setupRequired: curated?.setupRequired,
      hasSecret: envHasSecret,
      secretEnvVar: curated?.secretEnvVar,
      docsUrl: curated?.docsUrl || str(req.body?.docsUrl, 400) || undefined,
      status: setupRequired ? 'setup_required' : 'active',
      createdAt: ts,
      updatedAt: ts,
    };

    state.installedPlugins.unshift(plugin);
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'store_plugin:install',
      resourceType: 'plugin',
      resourceId: plugin.id,
      outcome: 'success',
      details: `Installed plugin "${plugin.name}"`,
    });
    store.save();
    res.status(201).json({ plugin });
  });

  router.patch('/store/plugins/:id', requirePerm('integrations:write', 'store'), (req, res) => {
    const id = paramStr(req.params.id);
    const plugin = store.getState().installedPlugins.find((p) => p.id === id);
    if (!plugin) {
      res.status(404).json({ error: 'Plugin not found' });
      return;
    }
    if (typeof req.body?.enabled === 'boolean') {
      plugin.enabled = req.body.enabled;
      plugin.status = plugin.enabled ? (plugin.setupRequired && !plugin.hasSecret ? 'setup_required' : 'active') : 'disabled';
    }
    if (typeof req.body?.endpointUrl === 'string') {
      const nextUrl = str(req.body.endpointUrl, 500);
      if (nextUrl) {
        const check = validateExternalUrl(nextUrl, {
          allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
        });
        if (!check.ok) {
          res.status(400).json({ error: check.error || 'Invalid plugin endpoint URL.' });
          return;
        }
      }
      plugin.endpointUrl = nextUrl || undefined;
    }
    plugin.updatedAt = nowIso();
    store.save();
    res.json({ plugin });
  });

  router.put('/store/plugins/:id/secret', requirePerm('integrations:write', 'store'), (req, res) => {
    const id = paramStr(req.params.id);
    const plugin = store.getState().installedPlugins.find((p) => p.id === id);
    if (!plugin) {
      res.status(404).json({ error: 'Plugin not found' });
      return;
    }
    const secret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
    if (!secret) {
      res.status(400).json({ error: 'Secret value is required.' });
      return;
    }
    plugin.sealedSecret = sealSecret(secret);
    plugin.hasSecret = true;
    if (typeof req.body?.secretEnvVar === 'string' && req.body.secretEnvVar.trim()) {
      plugin.secretEnvVar = str(req.body.secretEnvVar, 64);
    }
    plugin.status = plugin.enabled ? 'active' : 'disabled';
    plugin.updatedAt = nowIso();
    store.save();
    res.json({ ok: true, plugin: { ...plugin, sealedSecret: undefined } });
  });

  router.delete('/store/plugins/:id/secret', requirePerm('integrations:write', 'store'), (req, res) => {
    const id = paramStr(req.params.id);
    const plugin = store.getState().installedPlugins.find((p) => p.id === id);
    if (!plugin) {
      res.status(404).json({ error: 'Plugin not found' });
      return;
    }
    delete plugin.sealedSecret;
    plugin.hasSecret = false;
    plugin.status = plugin.setupRequired ? 'setup_required' : plugin.enabled ? 'active' : 'disabled';
    plugin.updatedAt = nowIso();
    store.save();
    res.json({ ok: true, plugin });
  });

  router.delete('/store/plugins/:id', requirePerm('integrations:write', 'store'), (req, res) => {
    const id = paramStr(req.params.id);
    const list = store.getState().installedPlugins;
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Plugin not found' });
      return;
    }
    list.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Official Marketplace Search & Trusted Skill Installation
  // -------------------------------------------------------------------------

  router.get('/store/marketplace/search', requirePerm('read', 'store'), async (req, res) => {
    const source = (str(req.query.source, 30) || 'all') as OfficialMarketSource;
    const q = str(req.query.q, 120);
    const live = req.query.live !== 'false';
    const result = await searchUnifiedOfficialMarketplace({ source, query: q, live });
    res.json(result);
  });

  router.post('/store/marketplace/install-skill', requirePerm('integrations:write', 'store'), async (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const state = store.getState();
    const slug = str(req.body?.slug, 80)
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const name = str(req.body?.name, 140);
    if (!slug || !name) {
      res.status(400).json({ error: 'Skill slug and name are required.' });
      return;
    }

    const existing = state.agentSkills.find((s) => s.slug === slug);
    if (existing) {
      res.json({ skill: existing, fetchedLive: false, alreadyInstalled: true });
      return;
    }

    const rawSkillUrl = str(req.body?.rawSkillUrl, 500);
    let markdownBody = str(req.body?.markdownBody, 24000);
    let fetchedLive = false;

    if (rawSkillUrl) {
      if (!isTrustedRawSkillUrl(rawSkillUrl)) {
        res.status(400).json({ error: 'Skill raw URL must originate from a trusted official repository prefix.' });
        return;
      }
      const fetched = await fetchTrustedRawSkillMarkdown(rawSkillUrl);
      if (fetched) {
        markdownBody = fetched;
        fetchedLive = true;
      }
    }

    if (!markdownBody) {
      markdownBody = `# ${name}\n\n${str(req.body?.description, 400) || 'Installed official skill module.'}`;
    }

    const scan = scanUntrustedSkillContent(markdownBody);
    const ts = nowIso();
    const skill: AgentSkill = {
      id: `skl-${randomUUID().slice(0, 8)}`,
      slug,
      name,
      owner: str(req.body?.publisher, 80) || 'official_marketplace',
      category: str(req.body?.tags?.[0], 40) || 'general',
      description: str(req.body?.description, 400) || `Official skill module (${name})`,
      source: 'marketplace',
      publisher: str(req.body?.publisher, 80) || undefined,
      version: '1.0.0',
      markdownBody,
      sources: ['marketplace'],
      allowedTools: [],
      verificationCriteria: [],
      grantsPermissions: false,
      trustStatus: scan.safe ? 'approved' : 'quarantined',
      injectionScan: scan,
      docsUrl: rawSkillUrl || undefined,
      createdAt: ts,
      updatedAt: ts,
    };

    state.agentSkills.unshift(skill);
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'store_skill:install',
      resourceType: 'agent_skill',
      resourceId: skill.id,
      outcome: 'success',
      details: `Installed marketplace skill "${skill.slug}" (trustStatus=${skill.trustStatus})`,
    });
    store.save();
    res.status(201).json({ skill, fetchedLive });
  });

  // -------------------------------------------------------------------------
  // JSON Hooks
  // -------------------------------------------------------------------------

  router.get('/store/hooks', requirePerm('read', 'store'), (_req, res) => {
    res.json({ hooks: store.getState().jsonHooks });
  });

  router.post('/store/hooks', requirePerm('integrations:write', 'store'), (req, res) => {
    const name = str(req.body?.name, 120);
    const event = str(req.body?.event, 40) as JsonHookEvent;
    const actionType = str(req.body?.actionType, 40) as KeplerJsonHook['actionType'];
    if (!name || !event || !actionType) {
      res.status(400).json({ error: 'Hook name, event, and actionType are required.' });
      return;
    }
    const targetUrl = str(req.body?.targetUrl, 500) || undefined;
    if (actionType === 'webhook_post' || actionType === 'webhook') {
      if (!targetUrl) {
        res.status(400).json({ error: 'Webhook URL is required for webhook_post hooks.' });
        return;
      }
      const check = validateExternalUrl(targetUrl, {
        allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
      });
      if (!check.ok) {
        res.status(400).json({ error: check.error || 'Webhook target URL rejected by SSRF policy.' });
        return;
      }
    }
    const ts = nowIso();
    const hook: KeplerJsonHook = {
      id: `hk-${randomUUID().slice(0, 8)}`,
      name,
      description: str(req.body?.description, 300) || undefined,
      event,
      matcher: str(req.body?.matcher, 160) || '*',
      actionType,
      targetUrl,
      note: str(req.body?.note, 400) || undefined,
      enabled: req.body?.enabled !== false,
      triggerCount: 0,
      createdAt: ts,
      updatedAt: ts,
    };
    store.getState().jsonHooks.unshift(hook);
    store.save();
    res.status(201).json({ hook });
  });

  router.patch('/store/hooks/:id', requirePerm('integrations:write', 'store'), (req, res) => {
    const id = paramStr(req.params.id);
    const hook = store.getState().jsonHooks.find((h) => h.id === id);
    if (!hook) {
      res.status(404).json({ error: 'Hook not found' });
      return;
    }
    if (typeof req.body?.enabled === 'boolean') hook.enabled = req.body.enabled;
    if (typeof req.body?.matcher === 'string') hook.matcher = str(req.body.matcher, 160) || '*';
    if (typeof req.body?.note === 'string') hook.note = str(req.body.note, 400) || undefined;
    if (typeof req.body?.targetUrl === 'string') {
      const nextUrl = str(req.body.targetUrl, 500);
      if (nextUrl) {
        const check = validateExternalUrl(nextUrl, {
          allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
        });
        if (!check.ok) {
          res.status(400).json({ error: check.error || 'Invalid webhook URL.' });
          return;
        }
      }
      hook.targetUrl = nextUrl || undefined;
    }
    hook.updatedAt = nowIso();
    store.save();
    res.json({ hook });
  });

  router.delete('/store/hooks/:id', requirePerm('integrations:write', 'store'), (req, res) => {
    const id = paramStr(req.params.id);
    const list = store.getState().jsonHooks;
    const idx = list.findIndex((h) => h.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Hook not found' });
      return;
    }
    list.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Browser Live Inspector & Chrome DevTools MCP Status
  // -------------------------------------------------------------------------

  router.get('/browser/chrome-mcp-status', requirePerm('read', 'browser'), (_req, res) => {
    res.json({ chromeMcp: getChromeDevToolsMcpStatus(store) });
  });

  router.post('/browser/inspect', requirePerm('runs:manage', 'browser'), async (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const rawUrl = str(req.body?.url, 600);
    if (!rawUrl) {
      res.status(400).json({ error: 'URL is required' });
      return;
    }
    try {
      const inspection = await inspectLiveBrowserUrl(rawUrl, {
        allowLoopback: allowHostWorkspace,
        store,
      });
      const subagent =
        req.body?.recordSubagent !== false ? recordBrowserVerifierSubagent(store, inspection, user.email) : undefined;
      res.json({
        ok: inspection.ok,
        inspection,
        chromeMcp: getChromeDevToolsMcpStatus(store),
        subagentSessionId: subagent?.id,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Browser inspection failed' });
    }
  });

  // -------------------------------------------------------------------------
  // Codebase Repo Study -> Central Brain Memory
  // -------------------------------------------------------------------------

  router.get('/brain/repo-study', requirePerm('read', 'brain'), (_req, res) => {
    res.json({ reports: store.getState().repoStudyReports });
  });

  router.post('/brain/repo-study', requirePerm('projects:write', 'brain'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const state = store.getState();
    const projectId = str(req.body?.projectId, 80) || undefined;
    const repositoryId = str(req.body?.repositoryId, 80) || undefined;
    const repo = repositoryId ? state.repositories.find((r) => r.id === repositoryId) : state.repositories[0];
    const idx = repo
      ? state.projectIndexes.find((i) => i.repositoryId === repo.id)
      : state.projectIndexes[0];

    const files = idx?.files ?? [];
    const langCounts = new Map<string, number>();
    for (const f of files) {
      langCounts.set(f.language, (langCounts.get(f.language) ?? 0) + 1);
    }

    const report: RepoStudyReportRecord = {
      id: `rstudy-${randomUUID().slice(0, 8)}`,
      projectId: projectId ?? repo?.projectId,
      repositoryId: repo?.id,
      repoName: repo?.fullName || str(req.body?.githubUrl, 160) || 'attached-workspace',
      sourceLabel: repo ? 'indexed_repository' : 'workspace_metadata',
      studiedAt: nowIso(),
      fileCount: files.length,
      languages: Array.from(langCounts.entries()).map(([language, count]) => ({ language, files: count })),
      stackSignals: idx?.technologies.map((t) => t.name) ?? [],
      insights: [
        {
          id: `ins-${randomUUID().slice(0, 8)}`,
          title: 'Indexed Architecture & API Surface',
          category: 'architecture',
          summary: `Observed ${files.length} indexed source files, ${idx?.apiCatalog.length ?? 0} API endpoints, and ${idx?.testCatalog.length ?? 0} test suites.`,
          rule: 'Preserve contract tests and server-side RBAC checks whenever modifying shared API surfaces.',
          evidencePaths: files.slice(0, 6).map((f) => f.path),
          tags: ['architecture', 'contracts'],
          ingestedToBrain: false,
        },
      ],
    };

    const ingestedMemories: MemoryEntry[] = [];
    if (req.body?.autoIngestToBrain) {
      const mTs = nowIso();
      for (const insight of report.insights) {
        const entry: MemoryEntry = {
          id: `mem-${randomUUID().slice(0, 8)}`,
          type: 'best_practice',
          title: insight.title,
          content: `${insight.summary}\nRule: ${insight.rule}`,
          scope: report.projectId ? 'project' : 'organization',
          projectId: report.projectId,
          repositoryId: report.repositoryId,
          source: 'repo_study',
          author: user.email,
          confidence: 0.9,
          version: 1,
          status: 'active',
          evidenceRefs: insight.evidencePaths,
          createdAt: mTs,
          updatedAt: mTs,
        };
        state.memoryEntries.unshift(entry);
        insight.ingestedToBrain = true;
        insight.memoryId = entry.id;
        ingestedMemories.push(entry);
      }
    }

    state.repoStudyReports.unshift(report);
    store.save();
    res.status(201).json({ report, ingestedMemories });
  });

  router.post('/brain/repo-study/:id/ingest', requirePerm('projects:write', 'brain'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const id = paramStr(req.params.id);
    const report = store.getState().repoStudyReports.find((r) => r.id === id);
    if (!report) {
      res.status(404).json({ error: 'Repo study report not found' });
      return;
    }
    const selectedIds = Array.isArray(req.body?.insightIds) ? new Set(strArr(req.body.insightIds, 40, 80)) : null;
    const ingestedMemories: MemoryEntry[] = [];
    const mTs = nowIso();
    for (const insight of report.insights) {
      if (insight.ingestedToBrain) continue;
      if (selectedIds && !selectedIds.has(insight.id)) continue;
      const entry: MemoryEntry = {
        id: `mem-${randomUUID().slice(0, 8)}`,
        type: 'best_practice',
        title: insight.title,
        content: `${insight.summary}\nRule: ${insight.rule}`,
        scope: report.projectId ? 'project' : 'organization',
        projectId: report.projectId,
        repositoryId: report.repositoryId,
        source: 'repo_study',
        author: user.email,
        confidence: 0.9,
        version: 1,
        status: 'active',
        evidenceRefs: insight.evidencePaths,
        createdAt: mTs,
        updatedAt: mTs,
      };
      store.getState().memoryEntries.unshift(entry);
      insight.ingestedToBrain = true;
      insight.memoryId = entry.id;
      ingestedMemories.push(entry);
    }
    store.save();
    res.json({ report, ingestedMemories });
  });

  router.delete('/brain/repo-study/:id', requirePerm('projects:write', 'brain'), (req, res) => {
    const id = paramStr(req.params.id);
    const list = store.getState().repoStudyReports;
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Repo study report not found' });
      return;
    }
    list.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  return router;
}
