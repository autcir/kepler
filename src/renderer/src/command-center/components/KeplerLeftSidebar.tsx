import { useEffect, useMemo, useState, type ReactElement } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Brain,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Code2,
  FileText,
  Folder,
  FolderGit2,
  FolderKanban,
  FolderOpen,
  GitFork,
  Inbox,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  Play,
  Plus,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Store,
  Terminal,
  Trash2,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import type {
  Agent,
  AgentRun,
  EngineeringVertical,
  HerdrCliProfile,
  HerdrSession,
  Project,
  Repository,
  Task,
  UserPublic,
} from '../../../../shared/commandCenter';
import keplerSymbol from '../../assets/kepler/symbol-small.svg';
import {
  formatRelativeTime,
  toneForStatus,
  type WorkspaceGroup,
} from '../agentManagerHelpers';
import { groupItemsByDay } from '../uiPrimitives';
import type { AutCirThemeDefinition } from '../themes';
import type { LeftNavGroupKey } from '../workspaceLayout';
import type { AgentStudioMode } from './AgentVerticalizerModal';

export interface KeplerLeftSidebarProps {
  open: boolean;
  width: number;
  activeView: string;
  centerMode: string;
  organizationName: string;
  currentUser: UserPublic;
  userInitials: string;
  activeTheme: AutCirThemeDefinition;
  projects: Project[];
  repositories: Repository[];
  focusedProjectId: string | null;
  primaryRepo: Repository | null;
  branchName: string;
  collapsedGroups: Record<LeftNavGroupKey, boolean>;
  sidebarFilter: string;
  workspaceGroups: WorkspaceGroup[];
  filteredVerticals: EngineeringVertical[];
  verticalCliBindings: Record<string, string>;
  herdrCatalog: HerdrCliProfile[];
  herdrSessions: HerdrSession[];
  agents: Agent[];
  tasks: Task[];
  runs: AgentRun[];
  skillsCount: number;
  attentionCount: number;
  selectedVerticalId: string;
  activeWorkflowId?: string | null;
  activePlanId?: string | null;
  activeStreamSessionId?: string | null;
  selectedSessionId?: string | null;
  busy: boolean;
  canGovern: boolean;
  canManage: boolean;
  workflowsOpened: boolean;
  setExplorerHost: (el: HTMLDivElement | null) => void;
  setWorkflowLibraryHost: (el: HTMLDivElement | null) => void;
  onCollapse: () => void;
  onExpand?: () => void;
  onSelectProject: (projectId: string | null) => void;
  onToggleGroup: (group: LeftNavGroupKey) => void;
  onSidebarFilterChange: (value: string) => void;
  onNavigateView: (view: string) => void;
  onSetCenterMode: (
    mode:
      | 'agent_thread'
      | 'inbox'
      | 'parallel_grid'
      | 'herdr_fleet'
      | 'themes'
      | 'editor'
      | 'workflows'
      | 'workspace_tools'
      | 'marketplace'
      | 'repo_study',
  ) => void;
  onStartNewMission: (projectId?: string, repositoryId?: string) => void;
  onOpenMission: (kind: 'workflow' | 'plan' | 'chat', id: string) => void;
  onFocusSession: (session: HerdrSession) => void;
  onOpenProjectSpace: (projectId: string) => void;
  onSelectVertical: (verticalId: string) => void;
  onBindVerticalCli: (verticalId: string, cliId: string) => void;
  onQuickLaunchVertical: (vertical: EngineeringVertical) => void;
  onQuickLaunchAgent?: (agent: Agent) => void;
  onSpawnSquad?: () => void;
  onOpenAgentStudio: (mode: AgentStudioMode) => void;
  onOpenWorkspaceOnboarding?: () => void;
  pinnedSessionIds?: Set<string>;
  onRenameConversation?: (sessionId: string, newTitle: string) => Promise<void>;
  onPinConversation?: (sessionId: string, pinned: boolean) => Promise<void>;
  onForkConversation?: (sessionId: string, title: string) => Promise<void>;
  onDeleteConversation?: (sessionId: string) => Promise<void>;
  onLogout?: () => void;
}

function shortCliLabel(cliId: string, catalog: HerdrCliProfile[]): string {
  const found = catalog.find((c) => c.id === cliId);
  if (!found) return cliId;
  return found.name
    .replace(/\s+CLI$/i, '')
    .replace(/^GitHub\s+/i, '')
    .trim();
}

export function KeplerLeftSidebar({
  open,
  width,
  activeView,
  centerMode,
  organizationName,
  currentUser,
  userInitials,
  activeTheme,
  projects,
  repositories,
  focusedProjectId,
  collapsedGroups,
  sidebarFilter,
  workspaceGroups,
  filteredVerticals,
  verticalCliBindings,
  herdrCatalog,
  herdrSessions,
  agents,
  tasks,
  runs,
  skillsCount,
  attentionCount,
  selectedVerticalId,
  activeWorkflowId,
  activePlanId,
  activeStreamSessionId,
  selectedSessionId,
  busy,
  canGovern,
  canManage,
  workflowsOpened,
  setExplorerHost,
  setWorkflowLibraryHost,
  onCollapse,
  onExpand,
  onSelectProject,
  onToggleGroup,
  onSidebarFilterChange,
  onNavigateView,
  onSetCenterMode,
  onStartNewMission,
  onOpenMission,
  onFocusSession,
  onSelectVertical,
  onBindVerticalCli,
  onQuickLaunchVertical,
  onQuickLaunchAgent,
  onOpenAgentStudio,
  onOpenWorkspaceOnboarding,
  pinnedSessionIds,
  onRenameConversation,
  onPinConversation,
  onForkConversation,
  onDeleteConversation,
  onLogout,
}: KeplerLeftSidebarProps): ReactElement {
  const [collapsedWorkspaces, setCollapsedWorkspaces] = useState<Record<string, boolean>>({});
  const [expandedWorkspacesAll, setExpandedWorkspacesAll] = useState<Record<string, boolean>>({});
  const [showAllVerticals, setShowAllVerticals] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const openTasksCount = tasks.filter(
    (t) => t.status !== 'done' && (!focusedProjectId || t.projectId === focusedProjectId),
  ).length;

  const activeSessions = useMemo(
    () => herdrSessions.filter((s) => s.state !== 'stopped'),
    [herdrSessions],
  );

  const visibleVerticals = useMemo(() => {
    if (showAllVerticals || sidebarFilter.trim().length > 0) return filteredVerticals;
    const base = filteredVerticals.slice(0, 5);
    if (selectedVerticalId && !base.some((v) => v.id === selectedVerticalId)) {
      const selected = filteredVerticals.find((v) => v.id === selectedVerticalId);
      if (selected) return [selected, ...base.slice(0, 4)];
    }
    return base;
  }, [filteredVerticals, showAllVerticals, sidebarFilter, selectedVerticalId]);

  const isNavActive = (id: string): boolean => {
    if (centerMode === 'module') return activeView === id;
    if (id === 'mission_control') {
      return centerMode === 'agent_thread' && !activeWorkflowId && !activePlanId && !activeStreamSessionId;
    }
    if (id === 'editor') return centerMode === 'editor';
    if (id === 'workflows') return centerMode === 'workflows';
    if (id === 'marketplace') return centerMode === 'marketplace';
    if (id === 'repo_study') return centerMode === 'repo_study';
    if (id === 'workspace_tools') return centerMode === 'workspace_tools';
    if (id === 'inbox_center') return centerMode === 'inbox';
    if (id === 'parallel_grid') return centerMode === 'parallel_grid';
    if (id === 'herdr_fleet') return centerMode === 'herdr_fleet';
    if (id === 'themes') return centerMode === 'themes';
    return false;
  };

  useEffect(() => {
    if (!openMenuId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpenMenuId(null);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.kp-conv-popover') && !target?.closest('.kp-conv-menu-btn')) {
        setOpenMenuId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [openMenuId]);

  function toggleWorkspaceTree(projectId: string): void {
    setCollapsedWorkspaces((prev) => ({ ...prev, [projectId]: !prev[projectId] }));
  }

  // Collapsed desktop icon rail (56px) — hidden on mobile (< 820px) via CSS
  if (!open) {
    return (
      <aside className="kp-left is-rail" aria-label="Primary navigation rail">
        <div className="kp-left-head">
          <button
            type="button"
            className="ag-icon-btn kp-touch-btn"
            onClick={() => (onExpand ? onExpand() : onCollapse())}
            aria-label="Expand sidebar"
            title="Expand sidebar (Cmd+B)"
          >
            <PanelLeftOpen size={16} aria-hidden="true" />
          </button>
        </div>

        <nav className="kp-nav-primary" aria-label="Primary destinations">
          <button
            type="button"
            className={`kp-nav-item ${centerMode === 'agent_thread' ? 'active' : ''}`}
            onClick={() => onStartNewMission(focusedProjectId ?? undefined)}
            aria-label="Conversations"
            title="Conversations"
          >
            <MessageSquare size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('inbox_center') || isNavActive('inbox') ? 'active' : ''}`}
            onClick={() => onSetCenterMode('inbox')}
            aria-label={attentionCount > 0 ? `Inbox (${attentionCount} pending)` : 'Inbox'}
            title="Inbox"
          >
            <Inbox size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('projects') ? 'active' : ''}`}
            onClick={() => onNavigateView('projects')}
            aria-label="Projects"
            title="Projects"
          >
            <FolderKanban size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('agents') ? 'active' : ''}`}
            onClick={() => onNavigateView('agents')}
            aria-label="Agents"
            title="Agents"
          >
            <Bot size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('workflows') ? 'active' : ''}`}
            onClick={() => onSetCenterMode('workflows')}
            aria-label="Workflows"
            title="Workflows"
          >
            <Workflow size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('repo_study') || isNavActive('brain') || isNavActive('documents') ? 'active' : ''}`}
            onClick={() => onSetCenterMode('repo_study')}
            aria-label="Knowledge"
            title="Knowledge"
          >
            <BookOpen size={16} aria-hidden="true" />
          </button>
        </nav>

        <div className="kp-left-footer" style={{ marginTop: 'auto' }}>
          <button
            type="button"
            className={`kp-nav-item ${!collapsedGroups.backoffice ? 'active' : ''}`}
            onClick={() => {
              if (onExpand) onExpand();
              if (collapsedGroups.backoffice) onToggleGroup('backoffice');
            }}
            aria-label="Settings"
            title="Settings and Back Office"
          >
            <Settings size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`ag-icon-btn kp-touch-btn ${centerMode === 'themes' ? 'active' : ''}`}
            onClick={() => onSetCenterMode('themes')}
            aria-label="Themes"
            title={`Theme: ${activeTheme.name}`}
          >
            <Palette size={15} aria-hidden="true" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      className="kp-left kp-ag-left open"
      style={{ width }}
      aria-label="Primary navigation"
    >
      {/* 1. Brand + Search + Collapse */}
      <div className="kp-left-head kp-ag-left-head">
        <button
          type="button"
          className="kp-brand kp-touch-btn"
          onClick={() => onStartNewMission(focusedProjectId ?? undefined)}
          title={`Kepler · ${organizationName}`}
        >
          <span className="kp-brand-mark">
            <img width="18" height="18" src={keplerSymbol} alt="" />
          </span>
          <span className="kp-brand-name">Kepler</span>
        </button>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
          <button
            type="button"
            className={`ag-icon-btn kp-touch-btn ${showSearch ? 'active' : ''}`}
            onClick={() => setShowSearch((v) => !v)}
            aria-label="Filter conversations"
            aria-pressed={showSearch}
            title="Filter conversations"
          >
            <Search size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ag-icon-btn kp-touch-btn"
            onClick={onCollapse}
            aria-label="Collapse sidebar to icons"
            title="Collapse sidebar (Cmd+B)"
          >
            <PanelLeftClose size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Editor File Explorer & Workflow Node Library Portals */}
      <div className="vdo-explorer-dock" ref={setExplorerHost} hidden={centerMode !== 'editor'} />
      {workflowsOpened && (
        <div
          className="ag-sidebar-scroll kepler-node-dock"
          hidden={centerMode !== 'workflows'}
          ref={setWorkflowLibraryHost}
        />
      )}

      {/* 2. Primary Navigation (max 7 items: Conversations, Inbox, Projects, Agents, Workflows, Knowledge, Settings) */}
      <div className="kp-ag-left-scroll" hidden={centerMode === 'editor' || centerMode === 'workflows'}>
        {showSearch && (
          <div className="kp-ag-filter-wrap">
            <input
              aria-label="Filter conversations and workspaces"
              className="ag-search cc-input"
              placeholder="Filter conversations..."
              value={sidebarFilter}
              onChange={(e) => onSidebarFilterChange(e.target.value)}
              autoFocus
            />
          </div>
        )}

        <nav className="kp-nav-primary" aria-label="Primary navigation">
          {/* 1. Conversations (New conversation on top) */}
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('mission_control') ? 'active' : ''}`}
            onClick={() => onStartNewMission(focusedProjectId ?? undefined)}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Start conversation</span>
          </button>

          {/* 2. Inbox */}
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('inbox_center') || isNavActive('inbox') ? 'active' : ''}`}
            onClick={() => onSetCenterMode('inbox')}
          >
            <Inbox size={15} aria-hidden="true" />
            <span>Inbox</span>
            {attentionCount > 0 && <span className="kp-nav-badge warn">{attentionCount}</span>}
          </button>

          {/* 3. Projects */}
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('projects') ? 'active' : ''}`}
            onClick={() => onNavigateView('projects')}
          >
            <FolderKanban size={15} aria-hidden="true" />
            <span>Projects</span>
            {projects.length > 0 && <span className="kp-nav-badge">{projects.length}</span>}
          </button>

          {/* 4. Agents (toggles specialists list or opens Agents view) */}
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('agents') ? 'active' : ''}`}
            onClick={() => onNavigateView('agents')}
          >
            <Bot size={15} aria-hidden="true" />
            <span>Agents</span>
            <span className="kp-nav-badge">{agents.length + filteredVerticals.length}</span>
          </button>

          {/* 5. Workflows */}
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('workflows') ? 'active' : ''}`}
            onClick={() => onSetCenterMode('workflows')}
          >
            <Workflow size={15} aria-hidden="true" />
            <span>Workflows</span>
          </button>

          {/* 6. Knowledge (Repo Study, Brain, Memory) */}
          <button
            type="button"
            className={`kp-nav-item ${isNavActive('repo_study') || isNavActive('brain') || isNavActive('documents') ? 'active' : ''}`}
            onClick={() => onSetCenterMode('repo_study')}
          >
            <BookOpen size={15} aria-hidden="true" />
            <span>Knowledge</span>
          </button>
        </nav>

        {/* Recent Conversations grouped by day under their workspace */}
        <section className="kp-ag-section" aria-label="Workspaces and conversations">
          <div className="kp-ag-section-head">
            <button
              type="button"
              className="kp-ag-section-toggle"
              aria-expanded={!collapsedGroups.conversations}
              onClick={() => onToggleGroup('conversations')}
            >
              {collapsedGroups.conversations ? <ChevronRight size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
              <span>Workspaces</span>
            </button>
            <button
              type="button"
              className="kp-ag-head-icon"
              title="Add, attach, or clone workspace"
              aria-label="Add workspace"
              onClick={() => (onOpenWorkspaceOnboarding ? onOpenWorkspaceOnboarding() : onNavigateView('projects'))}
            >
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>

          {!collapsedGroups.conversations && (
            <div className="kp-ag-tree">
              {workspaceGroups.length === 0 ? (
                <button
                  type="button"
                  className="kp-nav-item"
                  onClick={() => (onOpenWorkspaceOnboarding ? onOpenWorkspaceOnboarding() : onNavigateView('projects'))}
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>Add workspace</span>
                </button>
              ) : (
                workspaceGroups.map((group) => {
                  const groupKey = group.projectId || group.id;
                  const isCollapsed = Boolean(collapsedWorkspaces[groupKey]);
                  const isFocused = Boolean(group.projectId && focusedProjectId === group.projectId);
                  const projectSessions = activeSessions.filter(
                    (s) =>
                      (group.projectId && s.projectId === group.projectId) ||
                      (group.repositoryId && s.repositoryId === group.repositoryId),
                  );
                  const showAllItems = Boolean(expandedWorkspacesAll[groupKey]);
                  const visibleItems = showAllItems ? group.missions : group.missions.slice(0, 8);
                  const hiddenCount = Math.max(0, group.missions.length - visibleItems.length);
                  const dayGroups = groupItemsByDay(visibleItems, (m) => m.timestamp);

                  return (
                    <div key={group.id} className="kp-ag-ws-node">
                      <div className={`kp-ag-ws-row ${isFocused ? 'focused' : ''}`}>
                        <button
                          type="button"
                          className="kp-ag-chevron-btn"
                          aria-expanded={!isCollapsed}
                          aria-label={isCollapsed ? `Expand ${group.name}` : `Collapse ${group.name}`}
                          onClick={() => toggleWorkspaceTree(groupKey)}
                        >
                          {isCollapsed ? <ChevronRight size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          className="kp-ag-ws-trigger"
                          onClick={() => {
                            if (group.projectId) {
                              onSelectProject(isFocused ? null : group.projectId);
                            }
                            if (isCollapsed) toggleWorkspaceTree(groupKey);
                          }}
                          title={`Select workspace ${group.name}`}
                        >
                          {isCollapsed ? <Folder size={13} aria-hidden="true" /> : <FolderOpen size={13} aria-hidden="true" />}
                          <span className="kp-ag-truncate">{group.name}</span>
                        </button>
                        <div className="kp-ag-ws-actions">
                          <button
                            type="button"
                            className="kp-ag-ws-plus"
                            title={`New conversation in ${group.name}`}
                            aria-label={`New conversation in ${group.name}`}
                            onClick={() => onStartNewMission(group.projectId, group.repositoryId)}
                          >
                            <Plus size={13} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {!isCollapsed && (
                        <div className="kp-ag-ws-children">
                          {projectSessions.map((session) => (
                            <button
                              key={`pane-${session.id}`}
                              type="button"
                              className={`kp-ag-conv-row kp-conv-item ${selectedSessionId === session.id ? 'active' : ''}`}
                              onClick={() => onFocusSession(session)}
                              title={`${session.title} (${session.cliName})`}
                            >
                              <Terminal size={12} aria-hidden="true" style={{ color: 'var(--cc-ok)', flexShrink: 0 }} />
                              <span className="kp-ag-truncate">{session.title}</span>
                              <span className="kp-ag-conv-meta cc-mono">{session.cliName.split(' ')[0]}</span>
                            </button>
                          ))}

                          {dayGroups.map((dayGroup) => (
                            <div key={`${group.id}-${dayGroup.key}`}>
                              <div className="kp-day-group-label">{dayGroup.label}</div>
                              {dayGroup.items.map((item) => {
                                const isCurrent =
                                  (item.kind === 'workflow' && activeWorkflowId === item.id) ||
                                  (item.kind === 'plan' && activePlanId === item.id) ||
                                  (item.kind === 'chat' && activeStreamSessionId === item.id);
                                const tone = toneForStatus(item.status);
                                const isPinned = item.kind === 'chat' && Boolean(pinnedSessionIds?.has(item.id));
                                const isRenaming = item.kind === 'chat' && renamingId === item.id;
                                const menuOpen = openMenuId === item.id;

                                if (isRenaming) {
                                  return (
                                    <form
                                      key={`${item.kind}-${item.id}`}
                                      className="kp-ag-conv-rename"
                                      onSubmit={async (e) => {
                                        e.preventDefault();
                                        const next = renameDraft.trim();
                                        if (next && onRenameConversation) {
                                          await onRenameConversation(item.id, next);
                                        }
                                        setRenamingId(null);
                                      }}
                                    >
                                      <input
                                        aria-label="Conversation title"
                                        className="cc-input"
                                        style={{ fontSize: 12, padding: '0 8px', flex: 1 }}
                                        value={renameDraft}
                                        onChange={(e) => setRenameDraft(e.target.value)}
                                        autoFocus
                                      />
                                      <button type="submit" className="kp-ag-head-icon" aria-label="Save title">
                                        <Check size={13} aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        className="kp-ag-head-icon"
                                        aria-label="Cancel rename"
                                        onClick={() => setRenamingId(null)}
                                      >
                                        <X size={13} aria-hidden="true" />
                                      </button>
                                    </form>
                                  );
                                }

                                return (
                                  <div
                                    key={`${item.kind}-${item.id}`}
                                    className={`kp-conv-row-wrap ${isCurrent ? 'active' : ''}`}
                                  >
                                    <button
                                      type="button"
                                      className={`kp-ag-conv-row kp-conv-item ${isCurrent ? 'active' : ''}`}
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        onOpenMission(item.kind, item.id);
                                      }}
                                      title={item.title}
                                    >
                                      <span
                                        className={`kp-status-dot ${
                                          tone === 'ok'
                                            ? 'ok'
                                            : tone === 'warn'
                                              ? 'warn'
                                              : tone === 'danger'
                                                ? 'danger'
                                                : 'info'
                                        }`}
                                        aria-hidden="true"
                                      />
                                      {isPinned && <Pin size={11} aria-hidden="true" style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
                                      <span className="kp-ag-truncate">{item.title}</span>
                                      <span className="kp-ag-conv-meta">{formatRelativeTime(item.timestamp)}</span>
                                    </button>
                                    {item.kind === 'chat' && (
                                      <>
                                        <button
                                          type="button"
                                          className="kp-conv-menu-btn"
                                          aria-label={`Actions for ${item.title}`}
                                          aria-expanded={menuOpen}
                                          onClick={() => setOpenMenuId((cur) => (cur === item.id ? null : item.id))}
                                        >
                                          <MoreHorizontal size={14} aria-hidden="true" />
                                        </button>
                                        {menuOpen && (
                                          <div className="kp-conv-popover" role="menu">
                                            {onPinConversation && (
                                              <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => {
                                                  setOpenMenuId(null);
                                                  void onPinConversation(item.id, !isPinned);
                                                }}
                                              >
                                                <Pin size={13} aria-hidden="true" />
                                                <span>{isPinned ? 'Unpin' : 'Pin'}</span>
                                              </button>
                                            )}
                                            {onRenameConversation && (
                                              <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => {
                                                  setOpenMenuId(null);
                                                  setRenamingId(item.id);
                                                  setRenameDraft(item.title);
                                                }}
                                              >
                                                <Pencil size={13} aria-hidden="true" />
                                                <span>Rename</span>
                                              </button>
                                            )}
                                            {onForkConversation && (
                                              <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => {
                                                  setOpenMenuId(null);
                                                  void onForkConversation(item.id, `${item.title} (Fork)`);
                                                }}
                                              >
                                                <GitFork size={13} aria-hidden="true" />
                                                <span>Fork</span>
                                              </button>
                                            )}
                                            {onDeleteConversation && (
                                              <button
                                                type="button"
                                                role="menuitem"
                                                className="danger"
                                                onClick={() => {
                                                  setOpenMenuId(null);
                                                  void onDeleteConversation(item.id);
                                                }}
                                              >
                                                <Trash2 size={13} aria-hidden="true" />
                                                <span>Delete</span>
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ))}

                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              className="kp-ag-see-all"
                              onClick={() =>
                                setExpandedWorkspacesAll((prev) => ({ ...prev, [groupKey]: true }))
                              }
                            >
                              Show more ({hiddenCount})
                            </button>
                          )}

                          {projectSessions.length === 0 && group.missions.length === 0 && (
                            <div className="kp-ag-ws-empty">No conversations yet</div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              <button
                type="button"
                className={`kp-nav-item ${isNavActive('parallel_grid') ? 'active' : ''}`}
                onClick={() => onSetCenterMode('parallel_grid')}
              >
                <LayoutGrid size={14} aria-hidden="true" />
                <span>Playground</span>
                {activeSessions.length > 0 && <span className="kp-nav-badge">{activeSessions.length}</span>}
              </button>
            </div>
          )}
        </section>

        {/* Collapsible Specialists quick-launch (collapsed by default for calm sidebar) */}
        <section className="kp-ag-section" aria-label="Specialist quick launch">
          <div className="kp-ag-section-head">
            <button
              type="button"
              className="kp-ag-section-toggle"
              aria-expanded={!collapsedGroups.specialists}
              onClick={() => onToggleGroup('specialists')}
            >
              {collapsedGroups.specialists ? <ChevronRight size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
              <span>Specialists</span>
              <span className="kp-ag-section-count">{agents.length + filteredVerticals.length}</span>
            </button>
            <button
              type="button"
              className="kp-ag-head-icon"
              title="Create or verticalize agent"
              aria-label="Create or verticalize agent"
              onClick={() => onOpenAgentStudio('agent')}
            >
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>

          {!collapsedGroups.specialists && (
            <div className="kp-ag-spec-list">
              {agents.slice(0, 6).map((agent) => (
                <div key={agent.id} className="kp-ag-spec-row">
                  <button
                    type="button"
                    className="kp-ag-spec-trigger"
                    onClick={() => {
                      if (agent.assignedVerticalIds[0]) onSelectVertical(agent.assignedVerticalIds[0]);
                      else onNavigateView('agents');
                    }}
                    title={`${agent.name} (${agent.model})`}
                  >
                    <Bot size={13} aria-hidden="true" style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />
                    <span className="kp-ag-truncate">{agent.name}</span>
                  </button>
                  <span className="kp-ag-spec-right">
                    {canManage && onQuickLaunchAgent && (
                      <button
                        type="button"
                        className="kp-ag-spec-play"
                        disabled={busy}
                        title={`Launch ${agent.name} on Herdr`}
                        aria-label={`Launch ${agent.name}`}
                        onClick={() => onQuickLaunchAgent(agent)}
                      >
                        <Play size={11} aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </div>
              ))}

              {visibleVerticals.map((v) => {
                const boundCli = verticalCliBindings[v.id] || 'claude-code';
                const isSelected = selectedVerticalId === v.id;
                const liveCount = activeSessions.filter((s) => s.verticalId === v.id).length;

                return (
                  <div key={v.id} className={`kp-ag-spec-item ${isSelected ? 'active' : ''}`}>
                    <div className="kp-ag-spec-row">
                      <button
                        type="button"
                        className="kp-ag-spec-trigger"
                        onClick={() => onSelectVertical(v.id)}
                        title={`${v.code} ${v.name}`}
                      >
                        <span className="kp-ag-spec-code cc-mono">{v.code}</span>
                        <span className="kp-ag-truncate">{v.name}</span>
                      </button>

                      <span className="kp-ag-spec-right">
                        {liveCount > 0 ? (
                          <span className="kp-nav-badge">{liveCount}</span>
                        ) : (
                          <span className="kp-ag-engine-tag cc-mono">
                            {shortCliLabel(boundCli, herdrCatalog)}
                          </span>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            className="kp-ag-spec-play"
                            disabled={busy}
                            title={`Launch ${v.code} on Herdr`}
                            aria-label={`Launch ${v.name}`}
                            onClick={() => onQuickLaunchVertical(v)}
                          >
                            <Play size={11} aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    </div>

                    {isSelected && (
                      <div className="kp-ag-spec-cli-bar">
                        <Terminal size={12} aria-hidden="true" style={{ color: 'var(--cc-text-3)', flexShrink: 0 }} />
                        <select
                          aria-label={`Herdr CLI engine for ${v.name}`}
                          className="kp-ag-inline-cli-select"
                          value={boundCli}
                          disabled={busy || !canGovern}
                          onChange={(e) => onBindVerticalCli(v.id, e.target.value)}
                        >
                          {herdrCatalog.map((cli) => (
                            <option key={cli.id} value={cli.id}>
                              {cli.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredVerticals.length > 5 && sidebarFilter.trim().length === 0 && (
                <button
                  type="button"
                  className="kp-ag-see-all"
                  onClick={() => setShowAllVerticals((v) => !v)}
                >
                  {showAllVerticals ? 'Show less' : `Show all ${filteredVerticals.length} verticals`}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Expandable Settings & Back Office (all 13 Back Office views + Brain + IDE Store) */}
        {!collapsedGroups.backoffice && (
          <section className="kp-settings-drawer" aria-label="Settings and Back Office">
            <div className="kp-settings-group-title">Workspace &amp; Operations</div>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('overview') ? 'active' : ''}`}
              onClick={() => onNavigateView('overview')}
            >
              <LayoutDashboard size={14} aria-hidden="true" />
              <span>Overview</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('brain') ? 'active' : ''}`}
              onClick={() => onNavigateView('brain')}
            >
              <Brain size={14} aria-hidden="true" />
              <span>Brain</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('governor') ? 'active' : ''}`}
              onClick={() => onNavigateView('governor')}
            >
              <Scale size={14} aria-hidden="true" />
              <span>Governor</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('repositories') ? 'active' : ''}`}
              onClick={() => onNavigateView('repositories')}
            >
              <FolderGit2 size={14} aria-hidden="true" />
              <span>Repositories</span>
              <span className="kp-nav-badge">{repositories.length}</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('tasks') ? 'active' : ''}`}
              onClick={() => onNavigateView('tasks')}
            >
              <CheckSquare size={14} aria-hidden="true" />
              <span>Tasks</span>
              <span className="kp-nav-badge">{openTasksCount}</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('runs') ? 'active' : ''}`}
              onClick={() => onNavigateView('runs')}
            >
              <Activity size={14} aria-hidden="true" />
              <span>Runs</span>
              <span className="kp-nav-badge">{runs.length}</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('approvals') ? 'active' : ''}`}
              onClick={() => onNavigateView('approvals')}
            >
              <ShieldCheck size={14} aria-hidden="true" />
              <span>Approvals</span>
              {attentionCount > 0 && <span className="kp-nav-badge warn">{attentionCount}</span>}
            </button>

            <div className="kp-settings-group-title">Engineering &amp; Tools</div>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('herdr_fleet') ? 'active' : ''}`}
              onClick={() => onSetCenterMode('herdr_fleet')}
            >
              <Wrench size={14} aria-hidden="true" />
              <span>Herdr CLIs</span>
              <span className="kp-nav-badge">{herdrCatalog.length}</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('editor') ? 'active' : ''}`}
              onClick={() => onSetCenterMode('editor')}
            >
              <Code2 size={14} aria-hidden="true" />
              <span>Workspace Files</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('verticals') ? 'active' : ''}`}
              onClick={() => onNavigateView('verticals')}
            >
              <Layers size={14} aria-hidden="true" />
              <span>Verticals</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('agents') ? 'active' : ''}`}
              onClick={() => onNavigateView('agents')}
            >
              <Bot size={14} aria-hidden="true" />
              <span>Agent Fleet</span>
              <span className="kp-nav-badge">{agents.length}</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('documents') ? 'active' : ''}`}
              onClick={() => onNavigateView('documents')}
            >
              <FileText size={14} aria-hidden="true" />
              <span>Documents</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('governance') ? 'active' : ''}`}
              onClick={() => onNavigateView('governance')}
            >
              <Sliders size={14} aria-hidden="true" />
              <span>Governance</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('workspace_tools') ? 'active' : ''}`}
              onClick={() => onSetCenterMode('workspace_tools')}
            >
              <Terminal size={14} aria-hidden="true" />
              <span>Integrations</span>
            </button>
            <button
              type="button"
              className={`kp-nav-item ${isNavActive('marketplace') ? 'active' : ''}`}
              onClick={() => onSetCenterMode('marketplace')}
            >
              <Store size={14} aria-hidden="true" />
              <span>IDE Store</span>
              {skillsCount > 0 && <span className="kp-nav-badge">{skillsCount}</span>}
            </button>
          </section>
        )}
      </div>

      {/* 3. Item 7: Settings pinned at bottom */}
      <div className="kp-ag-bottom-stack" hidden={centerMode === 'editor' || centerMode === 'workflows'}>
        <button
          type="button"
          className={`kp-nav-item ${!collapsedGroups.backoffice ? 'active' : ''}`}
          aria-expanded={!collapsedGroups.backoffice}
          onClick={() => onToggleGroup('backoffice')}
        >
          <Settings size={15} aria-hidden="true" />
          <span>Settings</span>
          <span style={{ marginLeft: 'auto', display: 'inline-flex' }} aria-hidden="true">
            {collapsedGroups.backoffice ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
          </span>
        </button>
      </div>

      {/* 4. Minimal Account Footer */}
      <div className="kp-left-footer kp-ag-account-footer">
        <div className="ag-user-footer">
          <div className="ag-user-ident" title={`${currentUser.name} (${currentUser.role})`}>
            <span className="ag-avatar">{userInitials}</span>
            <span className="ag-user-name">{currentUser.name}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button
              type="button"
              className={`ag-icon-btn kp-touch-btn ${centerMode === 'themes' ? 'active' : ''}`}
              onClick={() => onSetCenterMode('themes')}
              aria-label="Themes"
              title={`Theme: ${activeTheme.name}`}
            >
              <Palette size={15} aria-hidden="true" />
            </button>
            {onLogout && (
              <button
                type="button"
                className="ag-icon-btn kp-touch-btn"
                onClick={onLogout}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
