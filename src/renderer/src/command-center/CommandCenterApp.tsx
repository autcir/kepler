import { WORKSPACE_AUTO_UPDATE_KEY } from '../../../shared/workspaceTools';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import {
  BookOpen,
  Bot,
  Brain,
  Code2,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Workflow,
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
import { CommandPalette, type PaletteQuickAction } from './components/CommandPalette';
import type { AgentsHubTab } from './views/AgentsHubView';
import { BrainView } from './views/BrainView';
import type { InboxHubTab } from './views/InboxHubView';
import type { KnowledgeHubTab } from './views/KnowledgeHubView';
import { MissionControlView } from './views/MissionControlView';
import { OverviewView } from './views/OverviewView';
import { ProjectsHubView, type ProjectsHubTab } from './views/ProjectsHubView';
import type { SettingsHubTab } from './views/SettingsHubView';
import {
  THEME_STORAGE_KEY,
  getThemeById,
  DEFAULT_WORKSPACE_THEME,
  resolveThemeId,
  type AutCirThemeId,
} from './themes';

export type NavView =
  | 'mission_control'
  | 'inbox'
  | 'overview'
  | 'brain'
  | 'projects'
  | 'workflows'
  | 'knowledge'
  | 'agents'
  | 'settings'
  | 'editor';

const NAV_ITEMS: Array<{ id: NavView; label: string; group: string; icon: typeof LayoutDashboard }> = [
  { id: 'mission_control', label: 'Chat', group: 'Workspace', icon: MessageSquare },
  { id: 'inbox', label: 'Inbox', group: 'Supervision', icon: Inbox },
  { id: 'overview', label: 'Overview', group: 'Operations', icon: LayoutDashboard },
  { id: 'brain', label: 'Brain', group: 'Intelligence', icon: Brain },
  { id: 'projects', label: 'Projects', group: 'Engineering', icon: FolderKanban },
  { id: 'workflows', label: 'Workflows', group: 'Engineering', icon: Workflow },
  { id: 'knowledge', label: 'Knowledge', group: 'Knowledge', icon: BookOpen },
  { id: 'agents', label: 'Agents', group: 'Execution', icon: Bot },
  { id: 'settings', label: 'Settings', group: 'System', icon: Settings },
  { id: 'editor', label: 'Editor', group: 'Engineering', icon: Code2 },
];

function isStudioView(
  view: NavView,
): view is 'mission_control' | 'inbox' | 'workflows' | 'knowledge' | 'agents' | 'settings' | 'editor' {
  return (
    view === 'mission_control' ||
    view === 'inbox' ||
    view === 'workflows' ||
    view === 'knowledge' ||
    view === 'agents' ||
    view === 'settings' ||
    view === 'editor'
  );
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
  const [inboxTab, setInboxTab] = useState<InboxHubTab>('queue');
  const [projectsTab, setProjectsTab] = useState<ProjectsHubTab>('projects');
  const [knowledgeTab, setKnowledgeTab] = useState<KnowledgeHubTab>('study');
  const [agentsTab, setAgentsTab] = useState<AgentsHubTab>('agents');
  const [settingsTab, setSettingsTab] = useState<SettingsHubTab>('appearance');
  const [focusedProjectId, setFocusedProjectId] = useState<string>();
  const [workflowBrief, setWorkflowBrief] = useState<{ projectId: string; text: string }>();
  const [workflowBrain, setWorkflowBrain] = useState<{ projectId: string; sessionId?: string }>();
  const [navigationRevision, setNavigationRevision] = useState(0);

  const setActiveView = useCallback((next: NavView) => {
    if (next !== 'workflows') setWorkflowBrief(undefined);
    if (next !== 'brain') setWorkflowBrain(undefined);
    updateActiveView(next);
    setNavigationRevision((revision) => revision + 1);
  }, []);

  const navigateTo = useCallback(
    (target: string, explicitTab?: string) => {
      switch (target) {
        case 'mission_control':
        case 'agent_thread':
          setActiveView('mission_control');
          return;
        case 'inbox':
        case 'approvals':
          if (explicitTab === 'alerts' || explicitTab === 'incidents' || explicitTab === 'queue') {
            setInboxTab(explicitTab);
          } else if (target === 'approvals') {
            setInboxTab('queue');
          }
          setActiveView('inbox');
          return;
        case 'overview':
          setActiveView('overview');
          return;
        case 'brain':
          setActiveView('brain');
          return;
        case 'projects':
        case 'repositories':
        case 'tasks':
          if (explicitTab === 'projects' || explicitTab === 'repositories' || explicitTab === 'tasks') {
            setProjectsTab(explicitTab);
          } else if (target === 'repositories' || target === 'tasks') {
            setProjectsTab(target);
          }
          setActiveView('projects');
          return;
        case 'workflows':
          setActiveView('workflows');
          return;
        case 'knowledge':
        case 'repo_study':
        case 'documents':
          if (explicitTab === 'study' || explicitTab === 'documents' || explicitTab === 'memory') {
            setKnowledgeTab(explicitTab);
          } else if (target === 'documents') {
            setKnowledgeTab('documents');
          } else if (target === 'repo_study') {
            setKnowledgeTab('study');
          }
          setActiveView('knowledge');
          return;
        case 'agents':
        case 'verticals':
        case 'runs':
        case 'herdr_fleet':
        case 'parallel_grid':
          if (
            explicitTab === 'agents' ||
            explicitTab === 'verticals' ||
            explicitTab === 'runs' ||
            explicitTab === 'herdr' ||
            explicitTab === 'grid'
          ) {
            setAgentsTab(explicitTab);
          } else if (target === 'verticals' || target === 'runs') {
            setAgentsTab(target);
          } else if (target === 'herdr_fleet') {
            setAgentsTab('herdr');
          } else if (target === 'parallel_grid') {
            setAgentsTab('grid');
          }
          setActiveView('agents');
          return;
        case 'settings':
        case 'themes':
        case 'bench':
        case 'workspace_tools':
        case 'marketplace':
        case 'governance':
        case 'governor':
          if (
            explicitTab === 'appearance' ||
            explicitTab === 'models' ||
            explicitTab === 'integrations' ||
            explicitTab === 'governance' ||
            explicitTab === 'team' ||
            explicitTab === 'runtime'
          ) {
            setSettingsTab(explicitTab);
          } else if (target === 'themes') {
            setSettingsTab('appearance');
          } else if (target === 'bench') {
            setSettingsTab('models');
          } else if (target === 'workspace_tools' || target === 'marketplace') {
            setSettingsTab('integrations');
          } else if (target === 'governance' || target === 'governor') {
            setSettingsTab('governance');
          }
          setActiveView('settings');
          return;
        case 'editor':
          setActiveView('editor');
          return;
        default:
          setActiveView('mission_control');
      }
    },
    [setActiveView],
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteCommand, setPaletteCommand] = useState<{
    seq: number;
    action: PaletteQuickAction | 'open_conversation';
    sessionId?: string;
    projectId?: string;
    repositoryId?: string;
  } | null>(null);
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
      } else {
        try {
          const me = await api.getMe();
          setUser(me.user);
          setOrg(me.organization);
        } catch {
          // Not authenticated via HttpOnly session cookie yet; login view will render.
        }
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
    if (
      activeView === 'brain' ||
      activeView === 'agents' ||
      activeView === 'knowledge' ||
      activeView === 'settings'
    ) {
      requests.push(api.getModelRoutes().then((result) => setModelRoutes(result.routes)));
    }
    if (activeView === 'overview') requests.push(api.getOverview().then(setOverview));
    if (activeView === 'inbox') {
      requests.push(
        api.getIncidents().then((result) => setIncidents(result.incidents)),
        api.getNotifications().then((result) => setNotifications(result.notifications)),
      );
    }
    if (activeView === 'projects' || activeView === 'settings') {
      requests.push(api.getTeam().then((result) => setMembers(result.members)));
    }
    if (activeView === 'settings') {
      requests.push(
        api.getPolicies().then((result) => setPolicies(result.policies)),
        api.getAuditLogs().then((result) => setAuditLogs(result.auditLogs)),
      );
    }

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
      <div className="cc-auth-page" data-cc-theme={themeId} data-cc-mode={activeTheme.mode}>
        <div className="cc-auth-card">
          <h1 className="cc-auth-title">Cannot connect to the Kepler workspace</h1>
          <p className="cc-auth-sub">{authError}</p>
          <button type="button" className="cc-btn cc-btn-primary kp-touch-btn" onClick={() => void loadAuthStatus()}>
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="cc-auth-page" data-cc-theme={themeId} data-cc-mode={activeTheme.mode}>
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

  const triggerPaletteCommand = (
    action: PaletteQuickAction | 'open_conversation',
    extra?: { sessionId?: string; projectId?: string; repositoryId?: string },
  ) => {
    setPaletteCommand({ seq: Date.now() + Math.random(), action, ...extra });
  };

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
          onNavigate={(v) => navigateTo(v)}
        />
      )}

      {activeView === 'overview' && (
        <OverviewView
          overview={overview}
          loading={loading}
          onRefresh={() => void refreshAll()}
          onNavigate={(v) => navigateTo(v)}
          onQuickAction={(kind) => {
            if (kind === 'project') navigateTo('projects', 'projects');
            else if (kind === 'repo') navigateTo('projects', 'repositories');
            else if (kind === 'task') navigateTo('projects', 'tasks');
            else if (kind === 'incident') navigateTo('inbox', 'incidents');
            else navigateTo('inbox', 'queue');
          }}
        />
      )}

      {activeView === 'projects' && (
        <ProjectsHubView
          activeTab={projectsTab}
          onTabChange={setProjectsTab}
          projects={projects}
          repositories={repositories}
          tasks={tasks}
          documents={documents}
          members={members}
          agents={agents}
          verticals={verticals}
          currentUser={user}
          focusedProjectId={focusedProjectId}
          onProjectAction={(projectId, action) => {
            setFocusedProjectId(projectId);
            navigateTo(action);
            if (action === 'brain') setWorkflowBrain({ projectId });
          }}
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
          navigateTo('projects', 'projects');
        }}
        projects={projects}
        repositories={repositories}
        verticals={verticals}
        plans={orchestrationPlans}
        approvals={approvals}
        incidents={incidents}
        notifications={notifications}
        brainSessions={brainSessions}
        agents={agents}
        tasks={tasks}
        runs={runs}
        documents={documents}
        memoryEntries={memoryEntries}
        budgets={budgets}
        integrations={integrations}
        members={members}
        policies={policies}
        auditLogs={auditLogs}
        appModelRoutes={modelRoutes}
        hubTabs={{
          inbox: inboxTab,
          projects: projectsTab,
          knowledge: knowledgeTab,
          agents: agentsTab,
          settings: settingsTab,
        }}
        onChangeHubTab={(hub, tab) => {
          if (hub === 'inbox') setInboxTab(tab as InboxHubTab);
          else if (hub === 'projects') setProjectsTab(tab as ProjectsHubTab);
          else if (hub === 'knowledge') setKnowledgeTab(tab as KnowledgeHubTab);
          else if (hub === 'agents') setAgentsTab(tab as AgentsHubTab);
          else if (hub === 'settings') setSettingsTab(tab as SettingsHubTab);
        }}
        currentUser={user}
        organizationName={org?.name ?? authStatus.organizationName}
        erosConfigured={authStatus.erosConfigured}
        themeId={themeId}
        onSelectTheme={handleSelectTheme}
        onOpenPalette={() => setPaletteOpen(true)}
        paletteOpen={paletteOpen}
        paletteCommand={paletteCommand}
        onNavigate={(view, tab) => navigateTo(view, tab)}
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
      <CommandPalette
        open={paletteOpen}
        navItems={NAV_ITEMS}
        projects={projects}
        repositories={repositories}
        conversations={brainSessions}
        activeThemeId={themeId}
        onClose={() => setPaletteOpen(false)}
        onSelectView={(viewId) => navigateTo(viewId)}
        onSelectProject={(projectId) => {
          setFocusedProjectId(projectId);
          navigateTo('projects', 'projects');
        }}
        onSelectRepository={(repo) => {
          setFocusedProjectId(repo.projectId);
          setActiveView('mission_control');
          triggerPaletteCommand('new_conversation', {
            projectId: repo.projectId,
            repositoryId: repo.id,
          });
        }}
        onSelectConversation={(session) => {
          setActiveView('mission_control');
          triggerPaletteCommand('open_conversation', { sessionId: session.id });
        }}
        onSelectTheme={handleSelectTheme}
        onQuickAction={(action) => {
          if (action === 'open_marketplace') {
            navigateTo('settings', 'integrations');
            return;
          }
          if (action === 'open_repo_study') {
            navigateTo('knowledge', 'study');
            return;
          }
          if (action === 'open_playground') {
            navigateTo('agents', 'grid');
            return;
          }
          if (action === 'open_herdr_fleet') {
            navigateTo('agents', 'herdr');
            return;
          }
          if (action === 'new_conversation') {
            setActiveView('mission_control');
          }
          triggerPaletteCommand(action);
        }}
      />

      {toastMsg && <div className="cc-toast" role="status">{toastMsg}</div>}
    </div>
  );
}
