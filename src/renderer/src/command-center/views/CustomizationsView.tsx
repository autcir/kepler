import { useEffect, useMemo, useState, type FormEvent, type ReactElement } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronRight,
  Code2,
  Cpu,
  Database,
  FileCode2,
  FlaskConical,
  GitBranch,
  Globe2,
  KeyRound,
  MoreVertical,
  Plug,
  Plus,
  Power,
  Puzzle,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  Agent,
  AgentRun,
  EngineeringVertical,
  IntegrationId,
  IntegrationPublic,
  MemoryEntry,
  ModelRoute,
  OrchestrationPlan,
  Project,
  Repository,
  Task,
  UserPublic,
} from '../../../../shared/commandCenter';
import {
  CURATED_PLUGIN_CATALOG,
  type CuratedPluginCatalogItem,
  type InstalledPlugin,
} from '../../../../shared/storeCatalog';
import { api } from '../apiClient';
import type { MissionRuntimeBridge } from '../missionRuntimeTypes';
import type { AutCirThemeId } from '../themes';
import { RepoStudyKnowledgeHub } from '../components/RepoStudyKnowledgeHub';
import { SkillsMarketplaceView } from '../components/SkillsMarketplaceView';
import { SideSheet } from '../components/UiStates';
import { AgentsHubView, type AgentsHubTab } from './AgentsHubView';

export type CustomizationsSubView = 'main' | 'skills_rules' | 'custom_agents' | 'mcp_servers';
type MainScope = 'marketplace' | 'installed';
type SkillsRulesTab = 'skills' | 'rules' | 'policies';

export interface CustomizationsViewProps {
  subView: CustomizationsSubView;
  onChangeSubView: (sub: CustomizationsSubView) => void;
  agentsTab: AgentsHubTab;
  onChangeAgentsTab: (tab: AgentsHubTab) => void;
  activeThemeId: AutCirThemeId;
  onSelectTheme: (themeId: AutCirThemeId) => void;
  projects: Project[];
  repositories: Repository[];
  focusedProjectId?: string;
  agents: Agent[];
  runs: AgentRun[];
  verticals: EngineeringVertical[];
  plans: OrchestrationPlan[];
  tasks: Task[];
  memoryEntries: MemoryEntry[];
  modelRoutes: ModelRoute[];
  integrations: IntegrationPublic[];
  currentUser: UserPublic;
  runtime: MissionRuntimeBridge;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

interface UnifiedPluginCard {
  key: string;
  kind: 'integration' | 'installed_plugin' | 'curated_plugin';
  name: string;
  description: string;
  tag?: { label: string; tone: 'warn' | 'muted' | 'ok' };
  iconKey: string;
  integration?: IntegrationPublic;
  installedPlugin?: InstalledPlugin;
  curatedPlugin?: CuratedPluginCatalogItem;
  alreadyInstalled?: boolean;
}

const INTEGRATION_DESCRIPTIONS: Record<string, string> = {
  github: 'Search code, inspect pull requests, review diffs, and manage repository webhooks.',
  slack: 'Deliver approval notifications, CI failure alerts, and workflow summaries to channels.',
  gemini: 'Primary reasoning, deep code generation, and multimodal inspection via Gemini API.',
  mcp: 'Connect remote HTTPS Model Context Protocol tool servers with live discovery.',
  sentry: 'Correlate production stack traces, release regressions, and real-time error spikes.',
  linear: 'Sync engineering tasks, triage issues, and link autonomous agent runs to tickets.',
  jira: 'Track sprint issues, release gates, and automated compliance transitions.',
  docker: 'Inspect container build context, Dockerfiles, and local runtime service health.',
  aws: 'Inspect cloud deployments, IAM posture, and production infrastructure telemetry.',
  eros: 'External execution telemetry & reasoning orchestrator control bridge.',
};

function renderBrandTile(iconKey: string): { icon: ReactElement; bg: string; fg: string } {
  const k = iconKey.toLowerCase();
  if (k.includes('github') || k.includes('git')) {
    return {
      icon: <GitBranch size={18} aria-hidden="true" />,
      bg: '#11131a',
      fg: '#eceef2',
    };
  }
  if (k.includes('gemini') || k.includes('ai')) {
    return {
      icon: <Sparkles size={18} aria-hidden="true" />,
      bg: '#16243b',
      fg: '#60a5fa',
    };
  }
  if (k.includes('security') || k.includes('owasp') || k.includes('eros')) {
    return {
      icon: <ShieldCheck size={18} aria-hidden="true" />,
      bg: '#261b0e',
      fg: '#fbbf24',
    };
  }
  if (k.includes('test') || k.includes('vitest') || k.includes('playwright')) {
    return {
      icon: <FlaskConical size={18} aria-hidden="true" />,
      bg: '#11251f',
      fg: '#34d399',
    };
  }
  if (k.includes('sql') || k.includes('database') || k.includes('postgres')) {
    return {
      icon: <Database size={18} aria-hidden="true" />,
      bg: '#162138',
      fg: '#60a5fa',
    };
  }
  if (k.includes('typescript') || k.includes('language') || k.includes('rust')) {
    return {
      icon: <Code2 size={18} aria-hidden="true" />,
      bg: '#142533',
      fg: '#38bdf8',
    };
  }
  if (k.includes('docker') || k.includes('devops') || k.includes('aws')) {
    return {
      icon: <Server size={18} aria-hidden="true" />,
      bg: '#2b180e',
      fg: '#fb923c',
    };
  }
  if (k.includes('openapi') || k.includes('api') || k.includes('browser')) {
    return {
      icon: <Globe2 size={18} aria-hidden="true" />,
      bg: '#112429',
      fg: '#2dd4bf',
    };
  }
  if (k.includes('mcp')) {
    return {
      icon: <Plug size={18} aria-hidden="true" />,
      bg: '#1e1933',
      fg: '#a78bfa',
    };
  }
  if (k.includes('linear') || k.includes('stripe')) {
    return {
      icon: <ZapTile size={18} />,
      bg: '#5b5ff6',
      fg: '#ffffff',
    };
  }
  if (k.includes('slack') || k.includes('sentry')) {
    return {
      icon: <Wrench size={18} aria-hidden="true" />,
      bg: '#2a1623',
      fg: '#f472b6',
    };
  }
  if (k.includes('lint')) {
    return {
      icon: <FileCode2 size={18} aria-hidden="true" />,
      bg: '#261524',
      fg: '#f472b6',
    };
  }
  return {
    icon: <Puzzle size={18} aria-hidden="true" />,
    bg: '#1a1d26',
    fg: '#cbd5e1',
  };
}

function ZapTile({ size }: { size: number }): ReactElement {
  return <Sparkles size={size} aria-hidden="true" />;
}

export function CustomizationsView({
  subView,
  onChangeSubView,
  agentsTab,
  onChangeAgentsTab,
  activeThemeId,
  onSelectTheme,
  projects,
  repositories,
  focusedProjectId,
  agents,
  runs,
  verticals,
  plans,
  tasks,
  memoryEntries,
  modelRoutes,
  integrations,
  currentUser,
  runtime,
  onRefresh,
  onToast,
}: CustomizationsViewProps): ReactElement {
  const [scope, setScope] = useState<MainScope>('installed');
  const [search, setSearch] = useState('');
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Sub-view tab for Skills & Rules
  const [skillsRulesTab, setSkillsRulesTab] = useState<SkillsRulesTab>('skills');

  // Configure integration SideSheet
  const [configIntegration, setConfigIntegration] = useState<IntegrationPublic | null>(null);
  const [endpointDraft, setEndpointDraft] = useState('');
  const [secretDraft, setSecretDraft] = useState('');
  const [savingIntegration, setSavingIntegration] = useState(false);

  // Custom Plugin SideSheet
  const [showAddPlugin, setShowAddPlugin] = useState(false);
  const [pluginName, setPluginName] = useState('');
  const [pluginPublisher, setPluginPublisher] = useState('custom');
  const [pluginDesc, setPluginDesc] = useState('');
  const [pluginCategory, setPluginCategory] = useState<InstalledPlugin['category']>('devops');
  const [pluginCaps, setPluginCaps] = useState('lint, diagnostics');
  const [creatingPlugin, setCreatingPlugin] = useState(false);

  useEffect(() => {
    if (!openMenuKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpenMenuKey(null);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.kp-ag-cust-popover') && !target?.closest('.kp-ag-cust-more')) {
        setOpenMenuKey(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [openMenuKey]);

  const installedPluginSlugs = useMemo(
    () => new Set(runtime.storePlugins.map((p) => p.slug.toLowerCase())),
    [runtime.storePlugins],
  );

  const cards = useMemo<UnifiedPluginCard[]>(() => {
    const q = search.trim().toLowerCase();
    const list: UnifiedPluginCard[] = [];

    if (scope === 'installed') {
      for (const integ of integrations) {
        const desc =
          INTEGRATION_DESCRIPTIONS[integ.id] ||
          integ.description ||
          integ.lastError ||
          `Workspace integration for ${integ.name}`;
        let tag: UnifiedPluginCard['tag'];
        if (integ.status === 'connected') {
          tag =
            integ.id === 'herdr' || integ.id === 'eros'
              ? { label: 'Built In', tone: 'muted' }
              : undefined;
        } else if (integ.status === 'error') {
          tag = { label: 'Error', tone: 'warn' };
        } else {
          tag = { label: 'Setup required', tone: 'warn' };
        }
        list.push({
          key: `int:${integ.id}`,
          kind: 'integration',
          name: integ.name,
          description: desc,
          tag,
          iconKey: `${integ.id} ${integ.name}`,
          integration: integ,
        });
      }

      for (const plugin of runtime.storePlugins) {
        list.push({
          key: `plg:${plugin.id}`,
          kind: 'installed_plugin',
          name: plugin.name,
          description: plugin.description,
          tag: plugin.enabled ? { label: 'Built In', tone: 'muted' } : { label: 'Disabled', tone: 'muted' },
          iconKey: `${plugin.slug} ${plugin.category}`,
          installedPlugin: plugin,
        });
      }
    } else {
      for (const item of CURATED_PLUGIN_CATALOG) {
        const isInstalled = installedPluginSlugs.has(item.slug.toLowerCase());
        list.push({
          key: `cur:${item.slug}`,
          kind: 'curated_plugin',
          name: item.name,
          description: item.description,
          tag: isInstalled ? { label: 'Installed', tone: 'ok' } : undefined,
          iconKey: `${item.slug} ${item.category}`,
          curatedPlugin: item,
          alreadyInstalled: isInstalled,
        });
      }
    }

    if (!q) return list;
    return list.filter((c) => `${c.name} ${c.description} ${c.tag?.label ?? ''}`.toLowerCase().includes(q));
  }, [scope, integrations, runtime.storePlugins, installedPluginSlugs, search]);

  const rulesCount = useMemo(
    () => memoryEntries.filter((m) => m.status === 'active').length,
    [memoryEntries],
  );
  const skillsAndRulesCount = runtime.governorSkills.length + rulesCount;
  const customAgentsCount = (agents.length > 0 ? agents.length : runtime.herdrAgents.length) + verticals.length;
  const mcpCount = runtime.storeMcpServers.length;

  async function handleSaveIntegration(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!configIntegration) return;
    setSavingIntegration(true);
    try {
      await api.configureIntegration(configIntegration.id as IntegrationId, {
        endpointUrl: endpointDraft.trim() || undefined,
        secret: secretDraft.trim() || undefined,
      });
      await Promise.all([onRefresh(), runtime.onRefreshMission()]);
      onToast(`Saved configuration for ${configIntegration.name}`);
      setConfigIntegration(null);
      setSecretDraft('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save integration');
    } finally {
      setSavingIntegration(false);
    }
  }

  async function handleTestIntegration(integ: IntegrationPublic): Promise<void> {
    setBusyKey(`int:${integ.id}`);
    try {
      const res = await api.testIntegration(integ.id as IntegrationId);
      await Promise.all([onRefresh(), runtime.onRefreshMission()]);
      onToast(
        res.ok
          ? `${integ.name} connected successfully.`
          : `${integ.name}: ${res.integration.lastError || 'check credentials'}`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Connection test failed');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDisconnectIntegration(integ: IntegrationPublic): Promise<void> {
    setBusyKey(`int:${integ.id}`);
    try {
      await api.disconnectIntegration(integ.id as IntegrationId);
      await Promise.all([onRefresh(), runtime.onRefreshMission()]);
      onToast(`Disconnected ${integ.name}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to disconnect integration');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleTogglePlugin(plugin: InstalledPlugin): Promise<void> {
    setBusyKey(`plg:${plugin.id}`);
    try {
      await api.updateStorePlugin(plugin.id, { enabled: !plugin.enabled });
      await runtime.onRefreshStore();
      onToast(`${plugin.name} ${plugin.enabled ? 'disabled' : 'enabled'}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update plugin');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemovePlugin(plugin: InstalledPlugin): Promise<void> {
    setBusyKey(`plg:${plugin.id}`);
    try {
      await api.deleteStorePlugin(plugin.id);
      await runtime.onRefreshStore();
      onToast(`Removed ${plugin.name}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to remove plugin');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleInstallCuratedPlugin(item: CuratedPluginCatalogItem): Promise<void> {
    setBusyKey(`cur:${item.slug}`);
    try {
      await api.installStorePlugin({
        curatedSlug: item.slug,
        name: item.name,
        slug: item.slug,
        publisher: item.publisher,
        version: item.version,
        description: item.description,
        category: item.category,
        capabilities: item.capabilities,
        source: 'curated',
      });
      await runtime.onRefreshStore();
      onToast(`Installed "${item.name}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to install plugin');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateCustomPlugin(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!pluginName.trim()) return;
    setCreatingPlugin(true);
    try {
      const slug = pluginName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      await api.installStorePlugin({
        name: pluginName.trim(),
        slug,
        publisher: pluginPublisher.trim() || 'custom',
        version: '1.0.0',
        description: pluginDesc.trim() || 'Custom workspace tool plugin',
        category: pluginCategory,
        capabilities: pluginCaps
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        source: 'custom',
      });
      await runtime.onRefreshStore();
      setPluginName('');
      setPluginDesc('');
      setShowAddPlugin(false);
      setScope('installed');
      onToast(`Registered custom plugin "${pluginName.trim()}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to register plugin');
    } finally {
      setCreatingPlugin(false);
    }
  }

  // DRILL-DOWN 1: Skills & Rules (Skills + Brain Memory / Repo Study + Tool Policies)
  if (subView === 'skills_rules') {
    return (
      <div className="kp-ag-cust-page">
        <div className="kp-ag-cust-crumb-row">
          <button type="button" className="kp-ag-back-link" onClick={() => onChangeSubView('main')}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Customizations</span>
          </button>
        </div>

        <header className="kp-ag-cust-header">
          <div>
            <h1 className="kp-ag-cust-title">Skills &amp; Rules</h1>
            <p className="kp-ag-cust-subtitle">
              Reusable SKILL.md playbooks, Central Brain codebase lessons, and tool execution policies.
            </p>
          </div>

          <div className="kp-ag-segmented" role="tablist" aria-label="Skills and Rules sections">
            <button
              type="button"
              role="tab"
              aria-selected={skillsRulesTab === 'skills'}
              className={`kp-ag-seg-btn ${skillsRulesTab === 'skills' ? 'active' : ''}`}
              onClick={() => setSkillsRulesTab('skills')}
            >
              Skills ({runtime.governorSkills.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={skillsRulesTab === 'rules'}
              className={`kp-ag-seg-btn ${skillsRulesTab === 'rules' ? 'active' : ''}`}
              onClick={() => setSkillsRulesTab('rules')}
            >
              Brain Rules ({rulesCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={skillsRulesTab === 'policies'}
              className={`kp-ag-seg-btn ${skillsRulesTab === 'policies' ? 'active' : ''}`}
              onClick={() => setSkillsRulesTab('policies')}
            >
              Policies ({runtime.governorCapabilities.length})
            </button>
          </div>
        </header>

        {skillsRulesTab === 'skills' && (
          <SkillsMarketplaceView
            skills={runtime.governorSkills}
            capabilities={runtime.governorCapabilities}
            mcpServers={runtime.storeMcpServers}
            plugins={runtime.storePlugins}
            activeThemeId={activeThemeId}
            allowedTabs={['skills']}
            initialTab="skills"
            hideHeader
            canGovern={runtime.canGovern}
            onSelectTheme={onSelectTheme}
            onRefreshGovernor={runtime.onRefreshMission}
            onRefreshStore={runtime.onRefreshStore}
            onToast={onToast}
          />
        )}

        {skillsRulesTab === 'rules' && (
          <RepoStudyKnowledgeHub
            projects={projects}
            repositories={repositories}
            focusedProjectId={focusedProjectId}
            memoryEntries={memoryEntries}
            reports={runtime.repoStudyReports}
            canWrite={runtime.canManage}
            hideHeader
            onRefreshAll={onRefresh}
            onRefreshReports={runtime.onRefreshStore}
            onToast={onToast}
          />
        )}

        {skillsRulesTab === 'policies' && (
          <SkillsMarketplaceView
            skills={runtime.governorSkills}
            capabilities={runtime.governorCapabilities}
            mcpServers={runtime.storeMcpServers}
            plugins={runtime.storePlugins}
            activeThemeId={activeThemeId}
            allowedTabs={['policies']}
            initialTab="policies"
            hideHeader
            canGovern={runtime.canGovern}
            onSelectTheme={onSelectTheme}
            onRefreshGovernor={runtime.onRefreshMission}
            onRefreshStore={runtime.onRefreshStore}
            onToast={onToast}
          />
        )}
      </div>
    );
  }

  // DRILL-DOWN 2: Custom Agents (Custom Agent Studio + Verticals + Herdr Fleet + Parallel Grid)
  if (subView === 'custom_agents') {
    return (
      <div className="kp-ag-cust-page">
        <div className="kp-ag-cust-crumb-row">
          <button type="button" className="kp-ag-back-link" onClick={() => onChangeSubView('main')}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Customizations</span>
          </button>
        </div>
        <AgentsHubView
          activeTab={agentsTab}
          onTabChange={onChangeAgentsTab}
          agents={agents}
          runs={runs}
          verticals={verticals}
          plans={plans}
          memoryEntries={memoryEntries}
          projects={projects}
          repositories={repositories}
          tasks={tasks}
          modelRoutes={modelRoutes}
          runtime={runtime}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      </div>
    );
  }

  // DRILL-DOWN 3: MCP Servers (Curated + Installed + Registry + Vault Secrets)
  if (subView === 'mcp_servers') {
    return (
      <div className="kp-ag-cust-page">
        <div className="kp-ag-cust-crumb-row">
          <button type="button" className="kp-ag-back-link" onClick={() => onChangeSubView('main')}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Customizations</span>
          </button>
        </div>

        <header className="kp-ag-cust-subhead">
          <div>
            <h1 className="kp-ag-cust-title">MCP Servers</h1>
            <p className="kp-ag-cust-subtitle">
              Manage local stdio &amp; remote HTTPS Model Context Protocol servers, AES-256-GCM vault secrets, and live registry discovery.
            </p>
          </div>
        </header>

        <SkillsMarketplaceView
          skills={runtime.governorSkills}
          capabilities={runtime.governorCapabilities}
          mcpServers={runtime.storeMcpServers}
          plugins={runtime.storePlugins}
          activeThemeId={activeThemeId}
          allowedTabs={['mcp']}
          initialTab="mcp"
          hideHeader
          canGovern={runtime.canGovern}
          onSelectTheme={onSelectTheme}
          onRefreshGovernor={runtime.onRefreshMission}
          onRefreshStore={runtime.onRefreshStore}
          onToast={onToast}
        />
      </div>
    );
  }

  // PRIMARY ANTIGRAVITY CUSTOMIZATIONS SURFACE
  return (
    <div className="kp-ag-cust-page">
      {/* Header: Customizations + Marketplace | Installed Segmented Toggle */}
      <header className="kp-ag-cust-header">
        <h1 className="kp-ag-cust-title">Customizations</h1>

        <div className="kp-ag-cust-header-right">
          <div className="kp-ag-segmented" role="tablist" aria-label="Customization catalog view">
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'marketplace'}
              className={`kp-ag-seg-btn ${scope === 'marketplace' ? 'active' : ''}`}
              onClick={() => setScope('marketplace')}
            >
              Marketplace
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'installed'}
              className={`kp-ag-seg-btn ${scope === 'installed' ? 'active' : ''}`}
              onClick={() => setScope('installed')}
            >
              Installed
            </button>
          </div>
        </div>
      </header>

      {/* Full-Width Rounded Search Bar */}
      <div className="kp-ag-cust-search">
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search customizations"
          placeholder="Search customizations..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Borderless 2-Column Plugin & Integration Grid */}
      {cards.length === 0 ? (
        <div className="kp-ag-cust-empty">
          No customizations matched "{search}". Switch between Marketplace and Installed or clear your query.
        </div>
      ) : (
        <div className="kp-ag-cust-grid" role="list" aria-label="Plugins and integrations">
          {cards.map((card) => {
            const tile = renderBrandTile(card.iconKey);
            const isMenuOpen = openMenuKey === card.key;
            const isBusy = busyKey === card.key;
            const isDisabledPlugin = card.kind === 'installed_plugin' && !card.installedPlugin?.enabled;

            return (
              <div
                key={card.key}
                role="listitem"
                className={`kp-ag-cust-item ${isMenuOpen ? 'menu-open' : ''}`}
              >
                <div
                  className="kp-ag-cust-icon"
                  style={{
                    background: tile.bg,
                    color: tile.fg,
                    opacity: isDisabledPlugin ? 0.55 : 1,
                  }}
                >
                  {tile.icon}
                </div>

                <div
                  className="kp-ag-cust-body"
                  onClick={() => {
                    if (card.kind === 'integration' && card.integration) {
                      setConfigIntegration(card.integration);
                      setEndpointDraft(card.integration.endpointUrl || '');
                      setSecretDraft('');
                    } else if (card.kind === 'curated_plugin' && card.curatedPlugin && !card.alreadyInstalled && runtime.canGovern) {
                      void handleInstallCuratedPlugin(card.curatedPlugin);
                    }
                  }}
                  style={{ cursor: card.kind === 'integration' || (card.kind === 'curated_plugin' && !card.alreadyInstalled) ? 'pointer' : 'default' }}
                >
                  <div className="kp-ag-cust-top">
                    <span className="kp-ag-cust-name">{card.name}</span>
                    {card.tag && (
                      <span className={`kp-ag-cust-tag ${card.tag.tone}`}>{card.tag.label}</span>
                    )}
                  </div>
                  <div className="kp-ag-cust-desc" title={card.description}>
                    {card.description}
                  </div>
                </div>

                <div className="kp-ag-cust-menu-wrap">
                  <button
                    type="button"
                    className="kp-ag-cust-more"
                    aria-label={`Actions for ${card.name}`}
                    aria-expanded={isMenuOpen}
                    disabled={isBusy}
                    onClick={() => setOpenMenuKey((cur) => (cur === card.key ? null : card.key))}
                  >
                    <MoreVertical size={15} aria-hidden="true" />
                  </button>

                  {isMenuOpen && (
                    <div className="kp-ag-cust-popover" role="menu">
                      {card.kind === 'integration' && card.integration && (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuKey(null);
                              setConfigIntegration(card.integration!);
                              setEndpointDraft(card.integration!.endpointUrl || '');
                              setSecretDraft('');
                            }}
                          >
                            <KeyRound size={13} aria-hidden="true" />
                            <span>Configure</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              const target = card.integration!;
                              setOpenMenuKey(null);
                              void handleTestIntegration(target);
                            }}
                          >
                            <RefreshCw size={13} aria-hidden="true" />
                            <span>Test Connection</span>
                          </button>
                          {card.integration.status === 'connected' && runtime.canGovern && (
                            <button
                              type="button"
                              role="menuitem"
                              className="danger"
                              onClick={() => {
                                const target = card.integration!;
                                setOpenMenuKey(null);
                                void handleDisconnectIntegration(target);
                              }}
                            >
                              <Power size={13} aria-hidden="true" />
                              <span>Disconnect</span>
                            </button>
                          )}
                        </>
                      )}

                      {card.kind === 'installed_plugin' && card.installedPlugin && (
                        <>
                          {runtime.canGovern && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                const target = card.installedPlugin!;
                                setOpenMenuKey(null);
                                void handleTogglePlugin(target);
                              }}
                            >
                              <Power size={13} aria-hidden="true" />
                              <span>{card.installedPlugin.enabled ? 'Disable' : 'Enable'}</span>
                            </button>
                          )}
                          {runtime.canGovern && (
                            <button
                              type="button"
                              role="menuitem"
                              className="danger"
                              onClick={() => {
                                const target = card.installedPlugin!;
                                setOpenMenuKey(null);
                                void handleRemovePlugin(target);
                              }}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                              <span>Uninstall</span>
                            </button>
                          )}
                        </>
                      )}

                      {card.kind === 'curated_plugin' && card.curatedPlugin && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={card.alreadyInstalled || !runtime.canGovern}
                          onClick={() => {
                            const target = card.curatedPlugin!;
                            setOpenMenuKey(null);
                            void handleInstallCuratedPlugin(target);
                          }}
                        >
                          {card.alreadyInstalled ? (
                            <>
                              <Check size={13} aria-hidden="true" />
                              <span>Installed</span>
                            </>
                          ) : (
                            <>
                              <Plus size={13} aria-hidden="true" />
                              <span>Install Plugin</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3 Antigravity Drill-Down Navigation Rows */}
      <nav className="kp-ag-cust-drill-list" aria-label="Additional customization categories">
        <button
          type="button"
          className="kp-ag-cust-drill-row"
          onClick={() => onChangeSubView('skills_rules')}
        >
          <span className="kp-ag-cust-drill-left">
            <span className="kp-ag-cust-drill-title">Skills &amp; Rules</span>
            <span className="kp-ag-cust-drill-count cc-num">{skillsAndRulesCount}</span>
          </span>
          <ChevronRight size={14} className="kp-ag-cust-drill-arrow" aria-hidden="true" />
        </button>

        <button
          type="button"
          className="kp-ag-cust-drill-row"
          onClick={() => onChangeSubView('custom_agents')}
        >
          <span className="kp-ag-cust-drill-left">
            <span className="kp-ag-cust-drill-title">Custom Agents</span>
            <span className="kp-ag-cust-drill-count cc-num">{customAgentsCount}</span>
          </span>
          <ChevronRight size={14} className="kp-ag-cust-drill-arrow" aria-hidden="true" />
        </button>

        <button
          type="button"
          className="kp-ag-cust-drill-row"
          onClick={() => onChangeSubView('mcp_servers')}
        >
          <span className="kp-ag-cust-drill-left">
            <span className="kp-ag-cust-drill-title">MCP Servers</span>
            <span className="kp-ag-cust-drill-count cc-num">{mcpCount}</span>
          </span>
          <ChevronRight size={14} className="kp-ag-cust-drill-arrow" aria-hidden="true" />
        </button>
      </nav>

      {scope === 'installed' && runtime.canGovern && (
        <div className="kp-ag-cust-foot-row">
          <button
            type="button"
            className="kp-ag-cust-add-btn"
            onClick={() => setShowAddPlugin(true)}
            title="Register custom plugin"
          >
            <Plus size={13} aria-hidden="true" />
            <span>Add Custom Plugin</span>
          </button>
        </div>
      )}

      {/* Configure Integration SideSheet */}
      <SideSheet
        open={Boolean(configIntegration)}
        title={configIntegration ? `Configure ${configIntegration.name}` : 'Configure Integration'}
        subtitle="Credentials are encrypted server-side in the AES-256-GCM workspace vault."
        onClose={() => setConfigIntegration(null)}
      >
        {configIntegration && (
          <form className="cc-stack-md" onSubmit={(e) => void handleSaveIntegration(e)}>
            <label className="cc-stack-xs" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="cc-panel-sub">Endpoint URL (optional)</span>
              <input
                className="cc-input cc-mono"
                placeholder="https://api.example.com"
                value={endpointDraft}
                onChange={(e) => setEndpointDraft(e.target.value)}
              />
            </label>
            <label className="cc-stack-xs" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="cc-panel-sub">
                API Key / Token {configIntegration.hasSecret ? '(already configured — enter new to replace)' : ''}
              </span>
              <input
                type="password"
                className="cc-input cc-mono"
                placeholder="sk-... or ghp_..."
                value={secretDraft}
                onChange={(e) => setSecretDraft(e.target.value)}
                autoFocus
              />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button type="button" className="cc-btn cc-btn-sm" onClick={() => setConfigIntegration(null)}>
                Cancel
              </button>
              <button
                type="submit"
                className="cc-btn cc-btn-primary cc-btn-sm"
                disabled={savingIntegration || !runtime.canGovern}
              >
                {savingIntegration ? 'Saving…' : 'Save Configuration'}
              </button>
            </div>
          </form>
        )}
      </SideSheet>

      {/* Register Custom Plugin SideSheet */}
      <SideSheet
        open={showAddPlugin && runtime.canGovern}
        title="Register Custom Plugin"
        subtitle="Add an internal workspace tool or IDE extension to your installed customizations."
        onClose={() => setShowAddPlugin(false)}
      >
        <form className="cc-stack-md" onSubmit={(e) => void handleCreateCustomPlugin(e)}>
          <input
            aria-label="Plugin name"
            className="cc-input"
            placeholder="Plugin name (e.g. Drizzle Schema Audit)"
            value={pluginName}
            onChange={(e) => setPluginName(e.target.value)}
            required
            autoFocus
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              aria-label="Plugin publisher"
              className="cc-input"
              placeholder="Publisher"
              value={pluginPublisher}
              onChange={(e) => setPluginPublisher(e.target.value)}
            />
            <select
              aria-label="Plugin category"
              className="cc-select"
              value={pluginCategory}
              onChange={(e) => setPluginCategory(e.target.value as InstalledPlugin['category'])}
            >
              <option value="devops">DevOps</option>
              <option value="language">Language</option>
              <option value="testing">Testing</option>
              <option value="lint">Lint &amp; Quality</option>
              <option value="security">Security</option>
              <option value="database">Database</option>
              <option value="api">API</option>
              <option value="git">Git</option>
            </select>
          </div>
          <input
            aria-label="Plugin capabilities"
            className="cc-input cc-mono"
            placeholder="Capabilities (comma separated)"
            value={pluginCaps}
            onChange={(e) => setPluginCaps(e.target.value)}
          />
          <textarea
            aria-label="Plugin description"
            className="cc-textarea"
            rows={3}
            placeholder="Short 1-line summary of what this plugin does..."
            value={pluginDesc}
            onChange={(e) => setPluginDesc(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="cc-btn cc-btn-sm" onClick={() => setShowAddPlugin(false)}>
              Cancel
            </button>
            <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm" disabled={creatingPlugin}>
              {creatingPlugin ? 'Installing…' : 'Install Plugin'}
            </button>
          </div>
        </form>
      </SideSheet>
    </div>
  );
}
