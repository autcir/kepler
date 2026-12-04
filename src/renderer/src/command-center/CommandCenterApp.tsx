import { WORKSPACE_AUTO_UPDATE_KEY } from '../../../shared/workspaceTools';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import {
  Activity,
  Bot,
  Brain,
  CheckSquare,
  FileText,
  FolderKanban,
  GitBranch,
  Inbox,
  Layers,
  LayoutDashboard,
  Palette,
  Scale,
  ShieldCheck,
  Sliders,
  Terminal,
} from 'lucide-react';
import type {
  Agent,
  AgentRun,
  Approval,
  AuditEvent,
  AuthStatus,
  BrainSession,
  BudgetLimit,
  EngineeringVertical,
  GovernancePolicy,
  Incident,
  IntegrationPublic,
  KnowledgeDocument,
  MemoryEntry,
  ModelRoute,
  OrchestrationPlan,
  Organization,
  OverviewSummary,
  Project,
  Repository,
  Task,
  TeamNotification,
  UserPublic,
} from '../../../shared/commandCenter';
import './commandCenter.css';
import './keplerIde.css';
import { ApiError, api, setSessionToken } from './apiClient';
import keplerSymbol from '../assets/kepler/symbol-small.svg';
import { AuthGate } from './AuthGate';
import { AgentsRunsView } from './views/AgentsRunsView';
import { ApprovalsInboxView } from './views/ApprovalsInboxView';
import { BrainView } from './views/BrainView';
import { DocumentsGovernanceView } from './views/DocumentsGovernanceView';
import { GovernorView } from './views/GovernorView';
import { MissionControlView } from './views/MissionControlView';
import { OverviewView } from './views/OverviewView';
import { ProjectsReposView } from './views/ProjectsReposView';
import { TasksView } from './views/TasksView';
import { VerticalsView } from './views/VerticalsView';
import {
  AUTCIR_THEMES,
  THEME_STORAGE_KEY,
  getThemeById,
  DEFAULT_WORKSPACE_THEME,
  resolveThemeId,
  toggleLightDarkTheme,
  type AutCirThemeId,
} from './themes';

type NavView =
  | 'brain'
  | 'governor'
  | 'mission_control'
  | 'overview'
  | 'projects'
  | 'repositories'
  | 'workspace_tools'
  | 'editor'
  | 'workflows'
  | 'tasks'
  | 'agents'
  | 'verticals'
  | 'runs'
  | 'approvals'
  | 'inbox'
  | 'documents'
  | 'governance';


const NAV_ITEMS: Array<{ id: NavView; label: string; group: string; icon: typeof LayoutDashboard }> = [
  { id: 'mission_control', label: 'Agent Manager', group: 'Intelligence', icon: Terminal },
  { id: 'brain', label: 'Brain', group: 'Intelligence', icon: Brain },
  { id: 'governor', label: 'Governor', group: 'Intelligence', icon: Scale },
  { id: 'overview', label: 'Overview', group: 'Operations', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', group: 'Engineering', icon: FolderKanban },
  { id: 'editor', label: 'Editor', group: 'Engineering', icon: FileText },
  { id: 'workspace_tools', label: 'GitHub & Docker', group: 'Engineering', icon: GitBranch },
  { id: 'repositories', label: 'Repositories', group: 'Engineering', icon: GitBranch },
  { id: 'workflows', label: 'Workflows', group: 'Engineering', icon: Layers },
  { id: 'tasks', label: 'Tasks', group: 'Engineering', icon: CheckSquare },
  { id: 'agents', label: 'Agents', group: 'Execution', icon: Bot },
  { id: 'verticals', label: 'Verticals', group: 'Execution', icon: Layers },
  { id: 'runs', label: 'Runs', group: 'Execution', icon: Activity },
  { id: 'approvals', label: 'Approvals', group: 'Supervision', icon: ShieldCheck },
  { id: 'inbox', label: 'Inbox', group: 'Supervision', icon: Inbox },
  { id: 'documents', label: 'Knowledge', group: 'Knowledge', icon: FileText },
  { id: 'governance', label: 'Governance', group: 'Governance', icon: Sliders },
];

function isStudioView(view: NavView): view is 'mission_control' | 'editor' | 'workspace_tools' | 'workflows' {
  return view === 'mission_control' || view === 'editor' || view === 'workspace_tools' || view === 'workflows';
}

export function CommandCenterApp(): ReactElement {
  const [themeId, setThemeId] = useState<AutCirThemeId>(() => {
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      return savedTheme ? resolveThemeId(savedTheme) : DEFAULT_WORKSPACE_THEME;
    } catch {
      return DEFAULT_WORKSPACE_THEME;
    }
  });
  const desktop = Boolean(window.yoji?.requestCommandCenter);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<UserPublic | null>(null);
  const [org, setOrg] = useState<Organization | null>(null);

  const [activeView, updateActiveView] = useState<NavView>('mission_control');
  const [focusedProjectId, setFocusedProjectId] = useState<string>();
  const [workflowBrief, setWorkflowBrief] = useState<{ projectId: string; text: string }>();
  const [workflowBrain, setWorkflowBrain] = useState<{ projectId: string; sessionId?: string }>();
  const [navigationRevision, setNavigationRevision] = useState(0);
  function setActiveView(next: NavView) {
    if (next !== 'workflows') setWorkflowBrief(undefined);
    if (next !== 'brain') setWorkflowBrain(undefined);
    updateActiveView(next);
    setNavigationRevision((revision) => revision + 1);
  }
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Domain state fetched strictly from /api/v1/*
  const [overview, setOverview] = useState<OverviewSummary | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [notifications, setNotifications] = useState<TeamNotification[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationPublic[]>([]);
  const [members, setMembers] = useState<UserPublic[]>([]);
  const [policies, setPolicies] = useState<GovernancePolicy[]>([]);
  const [budgets, setBudgets] = useState<BudgetLimit[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>([]);
  const [verticals, setVerticals] = useState<EngineeringVertical[]>([]);
  const [brainSessions, setBrainSessions] = useState<BrainSession[]>([]);
  const [orchestrationPlans, setOrchestrationPlans] = useState<OrchestrationPlan[]>([]);
  const [memoryEntries, setMemoryEntries] = useState<MemoryEntry[]>([]);
  const [modelRoutes, setModelRoutes] = useState<ModelRoute[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  const handleSelectTheme = useCallback(
    (nextId: AutCirThemeId) => {
      setThemeId(nextId);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextId);
      } catch {
        // Ignore storage quota / sandbox restrictions.
      }
      showToast(`Theme: ${getThemeById(nextId).name}`);
    },
    [showToast],
  );

  const handleToggleTheme = useCallback(() => {
    setThemeId((prev) => {
      const next = toggleLightDarkTheme(prev);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 4000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    if (!desktop || !user || !window.yoji?.installWorkspaceUpdate) return;
    let active = true;
    const check = async () => {
      try {
        if (window.localStorage.getItem(WORKSPACE_AUTO_UPDATE_KEY) !== 'true') return;
        const { update, autoInstallSupported } = await api.checkWorkspaceUpdate();
        if (!active || !autoInstallSupported || !update?.verifiedInstallationAvailable ||
          window.localStorage.getItem(WORKSPACE_AUTO_UPDATE_KEY) !== 'true') return;
        const installed = await window.yoji?.installWorkspaceUpdate?.(update.version);
        if (active && installed) showToast(`Verified Kepler ${installed.version} is installed. Restart when ready.`);
      } catch {
        // Keep the installed version on an unavailable feed or failed verification.
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 6 * 60 * 60 * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [desktop, user, showToast]);

  const loadAuthStatus = useCallback(async () => {
    try {
      if (desktop) {
        const session = await api.openDesktopWorkspace();
        setSessionToken(session.token);
        setUser(session.user);
      }
      const status = await api.getAuthStatus();
      setAuthStatus(status);
      setAuthError(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reach AutCir BFF (/api/v1/auth/status)');
    }
  }, [desktop]);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const requests: Promise<unknown>[] = [
      api.getMe().then((result) => setOrg(result.organization)),
      api.getProjects().then((result) => setProjects(result.projects)),
      api.getRepositories().then((result) => setRepositories(result.repositories)),
      api.getVerticals().then((result) => setVerticals(result.verticals)),
      api.getApprovals().then((result) => setApprovals(result.approvals)),
      api.getAgents().then((result) => setAgents(result.agents)),
      api.getTasks().then((result) => setTasks(result.tasks)),
      api.getRuns().then((result) => setRuns(result.runs)),
      api.getBrainSessions().then((result) => setBrainSessions(result.sessions)),
      api.getBrainPlans().then((result) => setOrchestrationPlans(result.plans)),
      api.getMemoryEntries().then((result) => setMemoryEntries(result.entries)),
      api.getDocuments().then((result) => setDocuments(result.documents)),
      api.getBudgets().then((result) => setBudgets(result.budgets)),
      api.getIntegrations().then((result) => setIntegrations(result.integrations)),
    ];
    if (activeView === 'brain' || activeView === 'verticals' || activeView === 'documents' || activeView === 'governance') {
      requests.push(api.getModelRoutes().then((result) => setModelRoutes(result.routes)));
    }
    if (activeView === 'overview') requests.push(api.getOverview().then(setOverview));
    if (activeView === 'approvals') requests.push(api.getIncidents().then((result) => setIncidents(result.incidents)));
    if (activeView === 'inbox') requests.push(api.getNotifications().then((result) => setNotifications(result.notifications)));
    if (activeView === 'governance' || activeView === 'projects' || activeView === 'tasks') {
      requests.push(api.getTeam().then((result) => setMembers(result.members)));
    }
    if (activeView === 'governance') requests.push(
      api.getPolicies().then((result) => setPolicies(result.policies)),
      api.getAuditLogs().then((result) => setAuditLogs(result.auditLogs)),
    );

    const results = await Promise.allSettled(requests);
    const error = results.find((result) => result.status === 'rejected')?.reason;
    if (error instanceof ApiError && error.status === 401) {
      setSessionToken(null);
      setUser(null);
      void loadAuthStatus();
    } else if (error) {
      showToast(error instanceof Error ? error.message : 'Failed to load workspace data');
    }
    setLoading(false);
  }, [activeView, user, loadAuthStatus, showToast]);

  useEffect(() => {
    if (user) void refreshAll();
  }, [user, refreshAll]);

  // Global keyboard shortcuts (Cmd/Ctrl+K Command Palette, Cmd/Ctrl+\ Sidebar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === 'Escape' && paletteOpen) {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen]);

  async function handleLogout(): Promise<void> {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless.
    }
    setSessionToken(null);
    setUser(null);
    void loadAuthStatus();
  }

  const activeTheme = getThemeById(themeId);

  if (authError) {
    return (
      <div className="cc-auth-page" data-cc-theme={themeId}>
        <div className="cc-auth-card">
          <h1 className="cc-auth-title">Cannot connect to the Kepler workspace</h1>
          <p className="cc-auth-sub">{authError}</p>
          <button type="button" className="cc-btn cc-btn-primary" onClick={() => void loadAuthStatus()}>
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="cc-auth-page" data-cc-theme={themeId}>
        <div className="cc-auth-card" role="status">
          <img width="42" height="42" src={keplerSymbol} alt="" />
          <h1 className="cc-auth-title">Kepler</h1>
          <p className="cc-auth-sub">Connecting to your workspace…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        status={authStatus}
        theme={themeId}
        onSelectTheme={handleSelectTheme}
        onAuthenticated={(u) => setUser(u)}
      />
    );
  }

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0];

  const paletteMatches = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(paletteQuery.trim().toLowerCase()),
  );

  const themeMatches = AUTCIR_THEMES.filter((t) => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return false;
    return (
      t.name.toLowerCase().includes(q) ||
      t.family.toLowerCase().includes(q) ||
      'theme'.includes(q) ||
      'omarchy'.includes(q)
    );
  });

  const workspaceContent = (
    <>
      {activeView === 'brain' && (
        <BrainView
          sessions={brainSessions}
          initialProjectId={workflowBrain?.projectId}
          initialSessionId={workflowBrain?.sessionId}
          onWorkflowBrief={(projectId, text) => {
            setFocusedProjectId(projectId);
            setWorkflowBrief({ projectId, text });
            setActiveView('workflows');
          }}
          repositories={repositories}
          plans={orchestrationPlans}
          verticals={verticals}
          projects={projects}
          agents={agents}
          approvals={approvals}
          memoryEntries={memoryEntries}
          modelRoutes={modelRoutes}
          currentUser={user}
          onRefresh={refreshAll}
          onToast={showToast}
          onNavigate={(v) => setActiveView(v as NavView)}
        />
      )}

      {activeView === 'governor' && (
        <GovernorView
          projects={projects}
          verticals={verticals}
          currentUser={user}
          onRefresh={refreshAll}
          onToast={showToast}
        />
      )}

      {activeView === 'overview' && (
        <OverviewView
          overview={overview}
          loading={loading}
          onRefresh={() => void refreshAll()}
          onNavigate={(v) => setActiveView(v as NavView)}
          onQuickAction={(kind) => {
            if (kind === 'project') setActiveView('projects');
            else if (kind === 'repo') setActiveView('repositories');
            else if (kind === 'task') setActiveView('tasks');
            else setActiveView('approvals');
          }}
        />
      )}

      {(activeView === 'projects' || activeView === 'repositories') && (
        <ProjectsReposView
          key={focusedProjectId ?? 'project-space'}
          mode={activeView}
          projects={projects}
          focusedProjectId={focusedProjectId}
          onProjectAction={(projectId, action) => {
            setFocusedProjectId(projectId);
            setActiveView(action);
            if (action === 'brain') setWorkflowBrain({ projectId });
          }}
          repositories={repositories}
          tasks={tasks}
          documents={documents}
          members={members}
          verticals={verticals}
          onRefresh={refreshAll}
          onToast={showToast}
        />
      )}

      {activeView === 'tasks' && (
        <TasksView
          tasks={tasks}
          projects={projects}
          repositories={repositories}
          members={members}
          agents={agents}
          currentUser={user}
          onRefresh={refreshAll}
          onToast={showToast}
        />
      )}

      {(activeView === 'agents' || activeView === 'runs') && (
        <AgentsRunsView
          mode={activeView}
          agents={agents}
          runs={runs}
          projects={projects}
          repositories={repositories}
          tasks={tasks}
          verticals={verticals}
          onRefresh={refreshAll}
          onToast={showToast}
        />
      )}

      {activeView === 'verticals' && (
        <VerticalsView
          verticals={verticals}
          agents={agents}
          tasks={tasks}
          plans={orchestrationPlans}
          memoryEntries={memoryEntries}
          repositories={repositories}
          modelRoutes={modelRoutes}
          onRefresh={refreshAll}
          onToast={showToast}
        />
      )}

      {(activeView === 'approvals' || activeView === 'inbox') && (
        <ApprovalsInboxView
          mode={activeView}
          approvals={approvals}
          incidents={incidents}
          notifications={notifications}
          projects={projects}
          currentUser={user}
          onRefresh={refreshAll}
          onToast={showToast}
        />
      )}

      {(activeView === 'documents' || activeView === 'governance') && (
        <DocumentsGovernanceView
          mode={activeView}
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
          currentUser={user}
          onRefresh={refreshAll}
          onToast={showToast}
        />
      )}
    </>
  );

  return (
    <div className="cc-root" data-cc-theme={themeId} data-cc-mode={activeTheme.mode} style={{ colorScheme: activeTheme.mode }}>
      <MissionControlView
        activeView={activeView}
        focusedProjectId={focusedProjectId}
        onSelectProject={(projectId) => setFocusedProjectId(projectId ?? undefined)}
        onOpenProjectSpace={(projectId) => {
          setFocusedProjectId(projectId);
          setActiveView('projects');
        }}
        projects={projects}
        repositories={repositories}
        verticals={verticals}
        plans={orchestrationPlans}
        approvals={approvals}
        brainSessions={brainSessions}
        agents={agents}
        tasks={tasks}
        runs={runs}
        documents={documents}
        memoryEntries={memoryEntries}
        budgets={budgets}
        integrations={integrations}
        currentUser={user}
        organizationName={org?.name ?? authStatus.organizationName}
        erosConfigured={authStatus.erosConfigured}
        themeId={themeId}
        onSelectTheme={handleSelectTheme}
        onToggleTheme={handleToggleTheme}
        onOpenPalette={() => setPaletteOpen(true)}
        paletteOpen={paletteOpen}
        onNavigate={(view) => {
          setActiveView(view as NavView);
        }}
        requestedView={isStudioView(activeView) ? activeView : 'module'}
        workspaceTitle={activeNavMeta.label}
        navigationRevision={navigationRevision}
        workspaceContent={workspaceContent}
        workflowBrief={workflowBrief}
        onWorkflowBrain={(projectId, sessionId) => {
          setActiveView('brain');
          setWorkflowBrain({ projectId, sessionId });
        }}
        desktop={desktop}
        onLogout={desktop ? undefined : () => void handleLogout()}
        onRefresh={refreshAll}
        onToast={showToast}
      />
      {paletteOpen && (
        <div className="cc-overlay" onClick={() => setPaletteOpen(false)}>
          <div className="cc-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="cc-modal-head">
              <h2 className="cc-modal-title">Command Palette</h2>
              <span className="cc-kbd">ESC</span>
            </div>
            <input
              autoFocus
              className="cc-input"
              placeholder="Jump to view or switch theme (Catppuccin, Claude, Tokyo Night)..."
              value={paletteQuery}
              onChange={(e) => setPaletteQuery(e.target.value)}
            />
            <div className="cc-row-list" style={{ marginTop: 10, maxHeight: 340, overflowY: 'auto' }}>
              {paletteMatches.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="cc-nav-item"
                    onClick={() => {
                      setActiveView(item.id);
                      setPaletteOpen(false);
                      setPaletteQuery('');
                    }}
                  >
                    <span className="cc-nav-item-left">
                      <Icon size={14} />
                      <span>{item.label}</span>
                    </span>
                    <span className="cc-row-meta">{item.group}</span>
                  </button>
                );
              })}
              {themeMatches.map((t) => (
                <button
                  key={`pal-theme-${t.id}`}
                  type="button"
                  className="cc-nav-item"
                  onClick={() => {
                    handleSelectTheme(t.id);
                    setPaletteOpen(false);
                    setPaletteQuery('');
                  }}
                >
                  <span className="cc-nav-item-left">
                    <Palette size={14} style={{ color: t.palette.accent }} />
                    <span>Theme: {t.name}</span>
                  </span>
                  <span className="cc-row-meta">{t.family}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {toastMsg && <div className="cc-toast" role="status">{toastMsg}</div>}
    </div>
  );
}
