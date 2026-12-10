import { randomUUID } from 'node:crypto';
import express, { type Router } from 'express';
import {
  CURATED_MCP_CATALOG,
  CURATED_OFFICIAL_SKILLS_CATALOG,
  CURATED_PLUGIN_CATALOG,
  type InstalledMcpServer,
  type InstalledPlugin,
  type JsonHookEvent,
  type KeplerJsonHook,
  type LiveMarketplaceItem,
  type OfficialMarketSource,
} from '../shared/storeCatalog';
import type { AgentSkill } from '../shared/commandCenter';
import { scanUntrustedSkillContent } from './governor/skillsCatalog';
import { safeFetchWithRetry } from './integrations/httpClient';
import { probeMcpServer } from './integrations/mcp';
import { probeStdioMcpServer } from './integrations/mcpStdio';
import { nowIso, paramStr, type AuthedRequest, type RouterHelpers, str, strArr } from './routerHelpers';
import { redactSecrets, sanitizeHttpUrl, validateExternalUrl } from './security';
import type { CommandCenterStore } from './store';

const VALID_HOOK_EVENTS: readonly JsonHookEvent[] = [
  'pre_tool_call',
  'post_tool_call',
  'pre_commit',
  'post_turn',
  'on_browser_inspect',
];

export function createStoreCatalogRouter(opts: {
  store: CommandCenterStore;
  requirePerm: RouterHelpers['requirePerm'];
  allowHostWorkspace: boolean;
}): Router {
  const router = express.Router();
  const { store, requirePerm } = opts;

  router.get('/store/mcp', requirePerm('read', 'integration'), (_req, res) => {
    const state = store.getState();
    res.json({
      servers: state.installedMcpServers,
      curatedCatalog: CURATED_MCP_CATALOG,
    });
  });

  router.post('/store/mcp', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const state = store.getState();
    const curatedSlug = str(req.body?.curatedSlug, 100);
    const curated = curatedSlug ? CURATED_MCP_CATALOG.find((c) => c.slug === curatedSlug) : undefined;

    const slug = curated?.slug || str(req.body?.slug, 100) || `mcp-${randomUUID().slice(0, 8)}`;
    const existing = state.installedMcpServers.find((s) => s.slug === slug);
    if (existing) {
      res.json({ server: existing, alreadyInstalled: true });
      return;
    }

    const transport: 'http' | 'stdio' =
      curated?.transport ?? (req.body?.transport === 'stdio' ? 'stdio' : 'http');
    const endpointRaw = str(req.body?.endpointUrl, 400) || curated?.defaultEndpointUrl || '';
    let endpointUrl: string | undefined;
    if (endpointRaw) {
      const checked = validateExternalUrl(endpointRaw);
      if (!checked.ok) {
        res.status(400).json({ error: checked.error });
        return;
      }
      endpointUrl = checked.url.toString();
    }

    const ts = nowIso();
    const server: InstalledMcpServer = {
      id: `mcp-${randomUUID().slice(0, 10)}`,
      slug,
      name: curated?.name || str(req.body?.name, 120) || slug,
      description: curated?.description || str(req.body?.description, 400) || 'MCP Tool Server',
      category: curated?.category ?? 'code',
      transport,
      endpointUrl,
      command: curated?.defaultCommand || str(req.body?.command, 200) || undefined,
      args: curated?.defaultArgs ?? (Array.isArray(req.body?.args) ? strArr(req.body.args, 20, 120) : undefined),
      secretEnvVar: curated?.secretEnvVar || str(req.body?.secretEnvVar, 80) || undefined,
      hasSecret: false,
      enabled: true,
      status: transport === 'stdio' ? 'connected' : endpointUrl ? 'unconfigured' : 'unconfigured',
      tools: curated?.tools ?? strArr(req.body?.tools, 50, 120),
      mcpAppSpec: curated?.mcpAppSpec,
      installedAt: ts,
      updatedAt: ts,
    };

    state.installedMcpServers.unshift(server);
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'store:mcp:install',
      resourceType: 'integration',
      resourceId: server.id,
      outcome: 'success',
      details: `Installed MCP server ${server.slug}`,
    });
    store.save();
    res.status(201).json({ server });
  });

  router.patch('/store/mcp/:id', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const server = store.getState().installedMcpServers.find((s) => s.id === id);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    if (typeof req.body?.enabled === 'boolean') server.enabled = req.body.enabled;
    if (typeof req.body?.endpointUrl === 'string') {
      const trimmed = req.body.endpointUrl.trim();
      if (trimmed) {
        const checked = validateExternalUrl(trimmed);
        if (!checked.ok) {
          res.status(400).json({ error: checked.error });
          return;
        }
        server.endpointUrl = checked.url.toString();
      } else {
        server.endpointUrl = undefined;
      }
    }
    if (typeof req.body?.command === 'string') server.command = str(req.body.command, 200) || undefined;
    if (Array.isArray(req.body?.tools)) server.tools = strArr(req.body.tools, 60, 120);
    server.updatedAt = nowIso();
    if (!server.enabled) server.status = 'disabled';
    store.save();
    res.json({ server });
  });

  router.post('/store/mcp/:id/probe', requirePerm('integrations:write', 'integration'), async (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const server = store.getState().installedMcpServers.find((s) => s.id === id);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    const started = Date.now();
    let ok = false;
    let errDetail: string | undefined;

    if (server.transport === 'stdio' && server.command) {
      const env: Record<string, string> = {};
      const secret = store.getMcpServerSecret(server.id);
      if (secret && server.secretEnvVar) env[server.secretEnvVar] = secret;
      const probe = await probeStdioMcpServer({
        serverId: server.id,
        command: server.command,
        args: server.args ?? [],
        env,
      });
      ok = probe.ok;
      if (probe.tools?.length) server.tools = probe.tools.map((t) => t.name);
      if (!probe.ok) errDetail = probe.error;
    } else if (server.endpointUrl) {
      const secret = store.getMcpServerSecret(server.id);
      const probe = await probeMcpServer(server.endpointUrl, secret ?? undefined);
      ok = probe.ok;
      if (!probe.ok) errDetail = probe.error;
    } else {
      errDetail = 'No endpoint URL or command configured.';
    }

    server.lastProbedAt = nowIso();
    server.status = !server.enabled ? 'disabled' : ok ? 'connected' : 'error';
    server.lastError = errDetail ? redactSecrets(errDetail) : undefined;
    server.updatedAt = server.lastProbedAt;
    store.save();
    res.json({ ok, server, latencyMs: Date.now() - started });
  });

  router.put('/store/mcp/:id/secret', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const server = store.getState().installedMcpServers.find((s) => s.id === id);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    const secret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
    if (!secret) {
      res.status(400).json({ error: 'Secret value is required' });
      return;
    }
    if (typeof req.body?.secretEnvVar === 'string' && req.body.secretEnvVar.trim()) {
      server.secretEnvVar = str(req.body.secretEnvVar, 80);
    }
    store.setMcpServerSecret(server.id, secret);
    server.hasSecret = true;
    server.updatedAt = nowIso();
    store.save();
    res.json({ ok: true, server });
  });

  router.delete('/store/mcp/:id/secret', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const server = store.getState().installedMcpServers.find((s) => s.id === id);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    store.setMcpServerSecret(server.id, null);
    server.hasSecret = false;
    server.updatedAt = nowIso();
    store.save();
    res.json({ ok: true, server });
  });

  router.delete('/store/mcp/:id', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const state = store.getState();
    const idx = state.installedMcpServers.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'MCP server not found' });
      return;
    }
    state.installedMcpServers.splice(idx, 1);
    store.setMcpServerSecret(id, null);
    store.save();
    res.json({ ok: true });
  });

  router.get('/store/plugins', requirePerm('read', 'integration'), (_req, res) => {
    const state = store.getState();
    res.json({
      plugins: state.installedPlugins,
      curatedCatalog: CURATED_PLUGIN_CATALOG,
    });
  });

  router.post('/store/plugins', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const state = store.getState();
    const curatedSlug = str(req.body?.curatedSlug, 100);
    const curated = curatedSlug ? CURATED_PLUGIN_CATALOG.find((p) => p.slug === curatedSlug) : undefined;
    const slug = curated?.slug || str(req.body?.slug, 100) || `plugin-${randomUUID().slice(0, 8)}`;

    const existing = state.installedPlugins.find((p) => p.slug === slug);
    if (existing) {
      res.json({ plugin: existing, alreadyInstalled: true });
      return;
    }

    const ts = nowIso();
    const plugin: InstalledPlugin = {
      id: `plg-${randomUUID().slice(0, 10)}`,
      slug,
      name: curated?.name || str(req.body?.name, 120) || slug,
      publisher: curated?.publisher || str(req.body?.publisher, 80) || 'community',
      version: curated?.version || str(req.body?.version, 32) || '1.0.0',
      description: curated?.description || str(req.body?.description, 500) || 'Workspace plugin extension.',
      category: curated?.category ?? 'editor',
      source: curated?.builtIn ? 'builtin' : curated ? 'curated' : (req.body?.source ?? 'custom'),
      enabled: true,
      configured: !(curated?.setupRequired),
      hasSecret: false,
      secretEnvVar: curated?.secretEnvVar,
      setupRequired: curated?.setupRequired,
      companionMcpSlug: curated?.companionMcpSlug,
      capabilities: curated?.capabilities ?? strArr(req.body?.capabilities, 20, 80),
      permissions: curated?.permissions ?? [],
      docsUrl: sanitizeHttpUrl(curated?.docsUrl || str(req.body?.docsUrl, 300)),
      installedAt: ts,
      updatedAt: ts,
    };

    state.installedPlugins.unshift(plugin);
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'store:plugin:install',
      resourceType: 'integration',
      resourceId: plugin.id,
      outcome: 'success',
      details: `Installed plugin ${plugin.slug}`,
    });
    store.save();
    res.status(201).json({ plugin });
  });

  router.patch('/store/plugins/:id', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const plugin = store.getState().installedPlugins.find((p) => p.id === id);
    if (!plugin) {
      res.status(404).json({ error: 'Plugin not found' });
      return;
    }
    if (typeof req.body?.enabled === 'boolean') plugin.enabled = req.body.enabled;
    plugin.updatedAt = nowIso();
    store.save();
    res.json({ plugin });
  });

  router.put('/store/plugins/:id/secret', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const plugin = store.getState().installedPlugins.find((p) => p.id === id);
    if (!plugin) {
      res.status(404).json({ error: 'Plugin not found' });
      return;
    }
    const secret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
    if (!secret) {
      res.status(400).json({ error: 'Secret value is required' });
      return;
    }
    store.setPluginSecret(plugin.id, secret);
    if (typeof req.body?.secretEnvVar === 'string' && req.body.secretEnvVar.trim()) {
      plugin.secretEnvVar = str(req.body.secretEnvVar, 80);
    }
    plugin.hasSecret = true;
    plugin.configured = true;
    plugin.updatedAt = nowIso();
    store.save();
    res.json({ ok: true, plugin });
  });

  router.delete('/store/plugins/:id/secret', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const plugin = store.getState().installedPlugins.find((p) => p.id === id);
    if (!plugin) {
      res.status(404).json({ error: 'Plugin not found' });
      return;
    }
    store.setPluginSecret(plugin.id, null);
    plugin.hasSecret = false;
    plugin.configured = !plugin.setupRequired;
    plugin.updatedAt = nowIso();
    store.save();
    res.json({ ok: true, plugin });
  });

  router.delete('/store/plugins/:id', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const state = store.getState();
    const idx = state.installedPlugins.findIndex((p) => p.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Plugin not found' });
      return;
    }
    if (state.installedPlugins[idx].source === 'builtin') {
      res.status(400).json({ error: 'Built-in core plugins cannot be removed; disable them instead.' });
      return;
    }
    state.installedPlugins.splice(idx, 1);
    store.setPluginSecret(id, null);
    store.save();
    res.json({ ok: true });
  });

  router.get('/store/marketplace/search', requirePerm('read', 'integration'), async (req, res) => {
    const source = (str(req.query.source, 40) || 'all') as OfficialMarketSource;
    const query = str(req.query.q, 120);
    const qLower = query.toLowerCase();

    const items: LiveMarketplaceItem[] = [];
    for (const p of CURATED_PLUGIN_CATALOG) {
      const mappedSource: Exclude<OfficialMarketSource, 'all'> =
        p.ecosystem === 'google_cloud' ? 'google' : (p.ecosystem ?? 'antigravity');
      items.push({
        id: `mkt-plg-${p.slug}`,
        kind: 'plugin',
        slug: p.slug,
        name: p.name,
        publisher: p.publisher,
        version: p.version,
        description: p.description,
        source: mappedSource,
        category: p.category,
        liveFromRegistry: false,
        builtIn: p.builtIn,
        setupRequired: p.setupRequired,
        secretEnvVar: p.secretEnvVar,
        companionMcpSlug: p.companionMcpSlug,
        capabilities: p.capabilities,
        permissions: p.permissions,
        docsUrl: p.docsUrl,
      });
    }
    for (const m of CURATED_MCP_CATALOG) {
      items.push({
        id: `mkt-mcp-${m.slug}`,
        kind: 'mcp',
        slug: m.slug,
        name: m.name,
        publisher: 'mcp',
        version: '1.0.0',
        description: m.description,
        source: 'mcp_market',
        category: m.category,
        liveFromRegistry: false,
        setupRequired: Boolean(m.secretEnvVar),
        secretEnvVar: m.secretEnvVar,
        tools: m.tools,
        transport: m.transport,
        command: m.defaultCommand,
        endpointUrl: m.defaultEndpointUrl,
        mcpAppSpec: m.mcpAppSpec,
      });
    }
    for (const s of CURATED_OFFICIAL_SKILLS_CATALOG) {
      items.push({
        id: `mkt-skl-${s.slug}`,
        kind: 'skill',
        slug: s.slug,
        name: s.name,
        publisher: s.publisher,
        version: '1.0.0',
        description: s.description,
        source: s.source,
        category: 'skill',
        liveFromRegistry: false,
        tags: s.tags,
        rawSkillUrl: s.rawUrl,
        markdownBody: s.markdownBody,
        docsUrl: s.docsUrl,
      });
    }

    const filtered = items.filter((item) => {
      if (source !== 'all' && item.source !== source) return false;
      if (!qLower) return true;
      return `${item.name} ${item.slug} ${item.description} ${item.publisher} ${item.category}`.toLowerCase().includes(qLower);
    });

    res.json({
      source,
      query,
      liveRegistryReachable: false,
      items: filtered,
    });
  });

  router.post('/store/marketplace/install-skill', requirePerm('governance:write', 'skill'), async (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const state = store.getState();
    const slug = str(req.body?.slug, 100);
    const name = str(req.body?.name, 140) || slug;
    if (!slug) {
      res.status(400).json({ error: 'Skill slug is required' });
      return;
    }

    const existing = state.agentSkills.find((s) => s.slug === slug);
    if (existing) {
      res.json({ skill: existing, fetchedLive: false, alreadyInstalled: true });
      return;
    }

    let markdownBody = str(req.body?.markdownBody, 20_000);
    let fetchedLive = false;
    const rawSkillUrl = sanitizeHttpUrl(str(req.body?.rawSkillUrl, 400));
    if (!markdownBody && rawSkillUrl) {
      const fetched = await safeFetchWithRetry(rawSkillUrl, { timeoutMs: 8_000, maxRetries: 0 });
      if (fetched.ok && fetched.text) {
        markdownBody = fetched.text.slice(0, 20_000);
        fetchedLive = true;
      }
    }
    if (!markdownBody) {
      markdownBody = `# ${name}\n\n${str(req.body?.description, 500)}`;
    }

    const scan = scanUntrustedSkillContent(markdownBody);
    const ts = nowIso();
    const skill: AgentSkill = {
      id: `skl-${randomUUID().slice(0, 10)}`,
      slug,
      name,
      description: str(req.body?.description, 500) || name,
      version: '1.0.0',
      category: 'marketplace',
      sourceType: rawSkillUrl ? 'remote_mcp_extension' : 'local_skill_md',
      sourceUrl: rawSkillUrl,
      markdownBody,
      trustStatus: scan.safe ? 'approved' : 'quarantined',
      grantsPermissions: false,
      injectionScan: scan,
      createdAt: ts,
      updatedAt: ts,
    };

    state.agentSkills.unshift(skill);
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'store:marketplace:install_skill',
      resourceType: 'skill',
      resourceId: skill.id,
      outcome: scan.safe ? 'success' : 'denied',
      details: `Installed marketplace skill ${skill.slug} trustStatus=${skill.trustStatus}`,
    });
    store.save();
    res.status(201).json({ skill, fetchedLive });
  });

  router.get('/store/hooks', requirePerm('read', 'integration'), (_req, res) => {
    res.json({ hooks: store.getState().jsonHooks });
  });

  router.post('/store/hooks', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const user = req.autcirUser!;
    const name = str(req.body?.name, 120);
    if (!name) {
      res.status(400).json({ error: 'Hook name is required' });
      return;
    }
    const event = VALID_HOOK_EVENTS.includes(req.body?.event) ? (req.body.event as JsonHookEvent) : 'pre_tool_call';
    const actionType = ['log', 'require_approval', 'block', 'webhook'].includes(String(req.body?.actionType))
      ? (String(req.body.actionType) as KeplerJsonHook['actionType'])
      : 'log';

    let targetUrl: string | undefined;
    if (actionType === 'webhook') {
      const rawUrl = str(req.body?.targetUrl, 400);
      if (rawUrl) {
        const checked = validateExternalUrl(rawUrl);
        if (!checked.ok) {
          res.status(400).json({ error: checked.error });
          return;
        }
        targetUrl = checked.url.toString();
      }
    }

    const ts = nowIso();
    const hook: KeplerJsonHook = {
      id: `hk-${randomUUID().slice(0, 10)}`,
      name,
      description: str(req.body?.description, 300) || str(req.body?.note, 300) || `${event} lifecycle guard`,
      event,
      matcher: str(req.body?.matcher, 120) || '*',
      actionType,
      commandOrUrl: targetUrl || str(req.body?.note, 200) || undefined,
      enabled: req.body?.enabled !== false,
      createdAt: ts,
      updatedAt: ts,
    };

    store.getState().jsonHooks.unshift(hook);
    store.appendAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'store:hook:create',
      resourceType: 'integration',
      resourceId: hook.id,
      outcome: 'success',
      details: `Created hook ${hook.name} (${hook.event})`,
    });
    store.save();
    res.status(201).json({ hook });
  });

  router.patch('/store/hooks/:id', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const hook = store.getState().jsonHooks.find((h) => h.id === id);
    if (!hook) {
      res.status(404).json({ error: 'Hook not found' });
      return;
    }
    if (typeof req.body?.enabled === 'boolean') hook.enabled = req.body.enabled;
    if (typeof req.body?.matcher === 'string') hook.matcher = str(req.body.matcher, 120) || '*';
    if (typeof req.body?.note === 'string') hook.description = str(req.body.note, 300);
    if (typeof req.body?.targetUrl === 'string' && req.body.targetUrl.trim()) {
      const checked = validateExternalUrl(req.body.targetUrl.trim());
      if (!checked.ok) {
        res.status(400).json({ error: checked.error });
        return;
      }
      hook.commandOrUrl = checked.url.toString();
    }
    hook.updatedAt = nowIso();
    store.save();
    res.json({ hook });
  });

  router.delete('/store/hooks/:id', requirePerm('integrations:write', 'integration'), (req: AuthedRequest, res) => {
    const id = paramStr(req.params.id);
    const hooks = store.getState().jsonHooks;
    const idx = hooks.findIndex((h) => h.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Hook not found' });
      return;
    }
    hooks.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  return router;
}
