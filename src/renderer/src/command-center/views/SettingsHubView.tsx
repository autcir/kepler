import type { ReactElement } from 'react';
import { Activity, Cpu, LogOut, Palette, Plug, ShieldCheck, Users } from 'lucide-react';
import type {
  AuditEvent,
  BudgetLimit,
  EngineeringVertical,
  GovernancePolicy,
  IntegrationPublic,
  KnowledgeDocument,
  MemoryEntry,
  ModelRoute,
  Project,
  Repository,
  UserPublic,
} from '../../../../shared/commandCenter';
import { SkillsMarketplaceView } from '../components/SkillsMarketplaceView';
import { StepStateBadge } from '../components/UiStates';
import type { MissionRuntimeBridge } from '../missionRuntimeTypes';
import type { AutCirThemeId } from '../themes';
import { BenchView } from './BenchView';
import { DocumentsGovernanceView } from './DocumentsGovernanceView';
import { GovernorView } from './GovernorView';
import { OpenVsxCatalog } from './OpenVsxCatalog';
import { ThemeStudioView } from './ThemeStudioView';
import { WorkspaceToolsView } from './WorkspaceToolsView';

export type SettingsHubTab =
  | 'appearance'
  | 'models'
  | 'integrations'
  | 'governance'
  | 'team'
  | 'runtime';

interface SettingsHubViewProps {
  activeTab: SettingsHubTab;
  onTabChange: (tab: SettingsHubTab) => void;
  desktop: boolean;
  organizationName: string;
  currentUser: UserPublic;
  themeId: AutCirThemeId;
  onSelectTheme: (themeId: AutCirThemeId) => void;
  projects: Project[];
  repositories: Repository[];
  verticals: EngineeringVertical[];
  documents: KnowledgeDocument[];
  memoryEntries: MemoryEntry[];
  modelRoutes: ModelRoute[];
  members: UserPublic[];
  integrations: IntegrationPublic[];
  policies: GovernancePolicy[];
  budgets: BudgetLimit[];
  auditLogs: AuditEvent[];
  runtime: MissionRuntimeBridge;
  onOpenHerdrClis: () => void;
  onLogout?: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function SettingsHubView({
  activeTab,
  onTabChange,
  desktop,
  organizationName,
  currentUser,
  themeId,
  onSelectTheme,
  projects,
  repositories,
  verticals,
  documents,
  memoryEntries,
  modelRoutes,
  members,
  integrations,
  policies,
  budgets,
  auditLogs,
  runtime,
  onOpenHerdrClis,
  onLogout,
  onRefresh,
  onToast,
}: SettingsHubViewProps): ReactElement {
  const activeIntegrationsCount = integrations.filter((i) => i.status === 'connected').length;
  const activeStoreCount =
    runtime.governorSkills.length + runtime.storeMcpServers.length + runtime.storePlugins.length;
  const activeMandatesCount = runtime.mandates.filter((m) => m.status === 'active').length;

  return (
    <div className="kp-view-page">
      <header className="kp-view-header">
        <div>
          <h1 className="kp-view-title">Settings</h1>
          <p className="kp-view-subtitle">
            Centralized workspace appearance, model router and benchmarks, integrations store, governance policies, team RBAC, and runtime telemetry.
          </p>
        </div>
      </header>

      <div className="kp-hub-tabs" role="tablist" aria-label="Settings sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'appearance'}
          className={`kp-hub-tab ${activeTab === 'appearance' ? 'active' : ''}`}
          onClick={() => onTabChange('appearance')}
        >
          <Palette size={14} aria-hidden="true" />
          <span>Appearance &amp; Updates</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'models'}
          className={`kp-hub-tab ${activeTab === 'models' ? 'active' : ''}`}
          onClick={() => onTabChange('models')}
        >
          <Cpu size={14} aria-hidden="true" />
          <span>Models &amp; Bench</span>
          <span className="kp-hub-tab-count cc-num">{modelRoutes.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'integrations'}
          className={`kp-hub-tab ${activeTab === 'integrations' ? 'active' : ''}`}
          onClick={() => onTabChange('integrations')}
        >
          <Plug size={14} aria-hidden="true" />
          <span>Integrations &amp; Store</span>
          <span className="kp-hub-tab-count cc-num">{activeIntegrationsCount + activeStoreCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'governance'}
          className={`kp-hub-tab ${activeTab === 'governance' ? 'active' : ''}`}
          onClick={() => onTabChange('governance')}
        >
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Governance &amp; Audit</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'team'}
          className={`kp-hub-tab ${activeTab === 'team' ? 'active' : ''}`}
          onClick={() => onTabChange('team')}
        >
          <Users size={14} aria-hidden="true" />
          <span>Team &amp; Access</span>
          <span className="kp-hub-tab-count cc-num">{members.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'runtime'}
          className={`kp-hub-tab ${activeTab === 'runtime' ? 'active' : ''}`}
          onClick={() => onTabChange('runtime')}
        >
          <Activity size={14} aria-hidden="true" />
          <span>Runtime &amp; Daemon</span>
        </button>
      </div>

      {activeTab === 'appearance' && (
        <div className="kp-settings-shell">
          <section className="cc-panel" aria-label="Workspace identity">
            <div className="cc-panel-head">
              <div>
                <h2 className="cc-panel-title">Workspace &amp; Account</h2>
                <span className="cc-panel-sub">
                  {organizationName} · Signed in as {currentUser.name} (<span className="cc-mono">{currentUser.role}</span>)
                </span>
              </div>
              {onLogout && (
                <button type="button" className="cc-btn cc-btn-sm" onClick={onLogout}>
                  <LogOut size={13} aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              )}
            </div>
          </section>

          <ThemeStudioView activeThemeId={themeId} onSelectTheme={onSelectTheme} embedded />

          <WorkspaceToolsView desktop={desktop} section="updates" hideHeader />
        </div>
      )}

      {activeTab === 'models' && (
        <div className="kp-settings-shell">
          <DocumentsGovernanceView
            mode="governance"
            forcedGovTab="router"
            hideGovTabs
            hideHeader
            documents={documents}
            memoryEntries={memoryEntries}
            verticals={verticals}
            modelRoutes={modelRoutes}
            projects={projects}
            repositories={repositories}
            members={members}
            integrations={integrations}
            policies={policies}
            budgets={budgets}
            auditLogs={auditLogs}
            currentUser={currentUser}
            onRefresh={onRefresh}
            onToast={onToast}
          />
          <GovernorView
            section="models"
            hideHeader
            projects={projects}
            verticals={verticals}
            currentUser={currentUser}
            onRefresh={onRefresh}
            onToast={onToast}
          />
          <BenchView embedded />
        </div>
      )}

      {activeTab === 'integrations' && (
        <div className="kp-settings-shell">
          <DocumentsGovernanceView
            mode="governance"
            forcedGovTab="integrations"
            hideGovTabs
            hideHeader
            documents={documents}
            memoryEntries={memoryEntries}
            verticals={verticals}
            modelRoutes={modelRoutes}
            projects={projects}
            repositories={repositories}
            members={members}
            integrations={integrations}
            policies={policies}
            budgets={budgets}
            auditLogs={auditLogs}
            currentUser={currentUser}
            onRefresh={onRefresh}
            onToast={onToast}
          />

          <SkillsMarketplaceView
            skills={runtime.governorSkills}
            capabilities={runtime.governorCapabilities}
            mcpServers={runtime.storeMcpServers}
            plugins={runtime.storePlugins}
            activeThemeId={themeId}
            allowedTabs={['skills', 'mcp', 'plugins', 'policies']}
            initialTab="skills"
            hideHeader
            canGovern={runtime.canGovern}
            onSelectTheme={onSelectTheme}
            onRefreshGovernor={runtime.onRefreshMission}
            onRefreshStore={runtime.onRefreshStore}
            onToast={onToast}
          />

          <WorkspaceToolsView desktop={desktop} section="github_docker" hideHeader />

          {desktop && <OpenVsxCatalog />}
        </div>
      )}

      {activeTab === 'governance' && (
        <div className="kp-settings-shell">
          <GovernorView
            section="governance"
            hideHeader
            projects={projects}
            verticals={verticals}
            currentUser={currentUser}
            onRefresh={onRefresh}
            onToast={onToast}
          />
          <DocumentsGovernanceView
            mode="governance"
            allowedGovTabs={['policies', 'audit']}
            hideHeader
            documents={documents}
            memoryEntries={memoryEntries}
            verticals={verticals}
            modelRoutes={modelRoutes}
            projects={projects}
            repositories={repositories}
            members={members}
            integrations={integrations}
            policies={policies}
            budgets={budgets}
            auditLogs={auditLogs}
            currentUser={currentUser}
            onRefresh={onRefresh}
            onToast={onToast}
          />
        </div>
      )}

      {activeTab === 'team' && (
        <div className="kp-settings-shell">
          <DocumentsGovernanceView
            mode="governance"
            forcedGovTab="team"
            hideGovTabs
            hideHeader
            documents={documents}
            memoryEntries={memoryEntries}
            verticals={verticals}
            modelRoutes={modelRoutes}
            projects={projects}
            repositories={repositories}
            members={members}
            integrations={integrations}
            policies={policies}
            budgets={budgets}
            auditLogs={auditLogs}
            currentUser={currentUser}
            onRefresh={onRefresh}
            onToast={onToast}
          />
        </div>
      )}

      {activeTab === 'runtime' && (
        <div className="kp-settings-shell">
          <section className="cc-panel" aria-label="Continuity Daemon and Crash Recovery">
            <div className="cc-panel-head">
              <div>
                <h2 className="cc-panel-title">Autonomous Continuity Daemon</h2>
                <span className="cc-panel-sub">
                  Background mandate scheduler, signal detector, and workspace recovery supervisor
                </span>
              </div>
              <StepStateBadge
                status={runtime.daemonState?.enabled ? 'verified' : 'blocked'}
                detail={runtime.daemonState?.enabled ? 'Enabled' : 'Paused'}
              />
            </div>
            <div className="cc-panel-body cc-stack-md">
              <div className="cc-kpi-grid">
                <div className="cc-kpi">
                  <div className="cc-kpi-label">Active Mandates</div>
                  <div className="cc-kpi-value cc-num">{activeMandatesCount}</div>
                  <div className="cc-kpi-sub cc-num">{runtime.mandates.length} total configured</div>
                </div>
                <div className="cc-kpi">
                  <div className="cc-kpi-label">Processed Keys</div>
                  <div className="cc-kpi-value cc-num">
                    {runtime.daemonState?.processedIdempotencyKeysCount ?? 0}
                  </div>
                  <div className="cc-kpi-sub">Idempotent cycles recorded</div>
                </div>
                <div className="cc-kpi">
                  <div className="cc-kpi-label">Realtime SSE</div>
                  <div className="cc-kpi-value">
                    {runtime.realtimeConnected ? 'Connected' : 'Reconnecting'}
                  </div>
                  <div className="cc-kpi-sub cc-num">
                    {runtime.storageStats?.realtime.connectedClients ?? 0} active stream client(s)
                  </div>
                </div>
                <div className="cc-kpi">
                  <div className="cc-kpi-label">Storage Engine</div>
                  <div className="cc-kpi-value cc-mono">
                    {runtime.storageStats?.storage.engine ?? 'sqlite-wal'}
                  </div>
                  <div className="cc-kpi-sub cc-num">
                    {runtime.storageStats?.storage.auditRows ?? 0} audit rows ·{' '}
                    {runtime.storageStats?.storage.streamTurns ?? 0} turns
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {runtime.canGovern && (
                  <>
                    <button
                      type="button"
                      className="cc-btn cc-btn-primary cc-btn-sm"
                      disabled={runtime.busy}
                      onClick={() =>
                        void runtime.onDaemonControl({ enabled: !runtime.daemonState?.enabled })
                      }
                    >
                      {runtime.daemonState?.enabled ? 'Pause Daemon' : 'Enable Daemon'}
                    </button>
                    <button
                      type="button"
                      className="cc-btn cc-btn-sm"
                      disabled={runtime.busy}
                      onClick={() => void runtime.onDaemonControl({ action: 'tick', forceDue: true })}
                    >
                      Run Tick Now
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="cc-btn cc-btn-sm"
                  disabled={runtime.busy}
                  onClick={() => void runtime.onCrashRecovery()}
                >
                  Run Crash Recovery Check
                </button>
                <button
                  type="button"
                  className="cc-btn cc-btn-sm"
                  onClick={runtime.onOpenMandates}
                >
                  Manage Mandates
                </button>
                <button
                  type="button"
                  className="cc-btn cc-btn-sm"
                  onClick={onOpenHerdrClis}
                >
                  Inspect Herdr CLIs
                </button>
              </div>
            </div>
          </section>

          {runtime.storageStats && (
            <section className="cc-panel" aria-label="Host runtime telemetry">
              <div className="cc-panel-head">
                <div>
                  <h2 className="cc-panel-title">Server Runtime &amp; Vault Security</h2>
                  <span className="cc-panel-sub">
                    Persistence path, LLM configuration, vault encryption mode, and stdio MCP pool
                  </span>
                </div>
              </div>
              <div className="cc-panel-body">
                <div className="cc-row-list">
                  <div className="cc-row-item">
                    <div>
                      <div className="cc-row-title">Database Path</div>
                      <div className="cc-row-meta cc-mono">{runtime.storageStats.storage.dbPath}</div>
                    </div>
                    <StepStateBadge status="verified" detail={runtime.storageStats.storage.engine} />
                  </div>
                  <div className="cc-row-item">
                    <div>
                      <div className="cc-row-title">LLM Gateway</div>
                      <div className="cc-row-meta cc-num">
                        {runtime.storageStats.llm.configuredModelRoutes} configured route(s)
                      </div>
                    </div>
                    <StepStateBadge
                      status={runtime.storageStats.llm.geminiConfigured ? 'verified' : 'waiting_machine'}
                      detail={runtime.storageStats.llm.geminiConfigured ? 'Gemini Configured' : 'API Key Missing'}
                    />
                  </div>
                  <div className="cc-row-item">
                    <div>
                      <div className="cc-row-title">Vault Master Key Mode</div>
                      <div className="cc-row-meta">AES-256-GCM credential encryption</div>
                    </div>
                    <StepStateBadge
                      status={runtime.storageStats.vaultKeyMode === 'persistent' ? 'verified' : 'waiting_machine'}
                      detail={runtime.storageStats.vaultKeyMode ?? 'ephemeral'}
                    />
                  </div>
                  {runtime.storageStats.mcpStdioPool && (
                    <div className="cc-row-item">
                      <div>
                        <div className="cc-row-title">MCP Stdio Pool</div>
                        <div className="cc-row-meta cc-num">
                          {runtime.storageStats.mcpStdioPool.activeConnections} /{' '}
                          {runtime.storageStats.mcpStdioPool.maxConnections} active connection(s)
                        </div>
                      </div>
                      <StepStateBadge
                        status="verified"
                        detail={`${runtime.storageStats.mcpStdioPool.entries.length} entries`}
                      />
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
