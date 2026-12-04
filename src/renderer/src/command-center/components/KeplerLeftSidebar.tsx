import { useMemo, useState, type ReactElement } from 'react';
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
  FolderOpen,
  GitFork,
  Inbox,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Palette,
  PanelLeftClose,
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

  function toggleWorkspaceTree(projectId: string): void {
    setCollapsedWorkspaces((prev) => ({ ...prev, [projectId]: !prev[projectId] }));
  }

  return (
    <aside
      className={`kp-left kp-ag-left ${open ? 'open' : 'collapsed'}`}
      style={{ width: open ? width : 0 }}
      aria-hidden={!open}
      aria-label="Agent Manager sidebar"
    >
      {/* 1. Antigravity Clean Brand + Search + Collapse */}
      <div className="kp-left-head kp-ag-left-head">
        <button
          type="button"
          className="kp-brand"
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
            className={`ag-icon-btn ${showSearch ? 'active' : ''}`}
            onClick={() => setShowSearch((v) => !v)}
            aria-label="Filter conversations"
            title="Filter"
          >
            <Search size={14} />
          </button>
          <button
            type="button"
            className="ag-icon-btn"
            onClick={onCollapse}
            aria-label="Collapse left sidebar"
            title="Hide sidebar (Cmd+B)"
          >
            <PanelLeftClose size={14} />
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

      {/* 2. Main Antigravity Navigation */}
      <div className="kp-ag-left-scroll" hidden={centerMode === 'editor' || centerMode === 'workflows'}>
        {showSearch && (
          <div className="kp-ag-filter-wrap">
            <input
              aria-label="Filter conversations and workspaces"
              className="ag-search"
              placeholder="Search…"
              value={sidebarFilter}
              onChange={(e) => onSidebarFilterChange(e.target.value)}
              autoFocus
            />
          </div>
        )}

        {/* Primary Antigravity Rows: Inbox & Start conversation */}
        <div className="kp-ag-top-actions">
          <button
            type="button"
            className={`kp-ag-row ${isNavActive('inbox_center') ? 'active' : ''}`}
            onClick={() => onSetCenterMode('inbox')}
          >
            <span className="kp-ag-row-left">
              <Inbox size={14} />
              <span>Inbox</span>
            </span>
            {attentionCount > 0 && <span className="kp-ag-badge warn">{attentionCount}</span>}
          </button>

          <button
            type="button"
            className={`kp-ag-row ${isNavActive('mission_control') ? 'active' : ''}`}
            onClick={() => onStartNewMission(focusedProjectId ?? undefined)}
          >
            <span className="kp-ag-row-left">
              <Plus size={14} />
              <span>Start conversation</span>
            </span>
          </button>
        </div>

        {/* Workspaces Tree (Antigravity signature) */}
        <section className="kp-ag-section" aria-label="Workspaces">
          <div className="kp-ag-section-head">
            <button
              type="button"
              className="kp-ag-section-toggle"
              aria-expanded={!collapsedGroups.conversations}
              onClick={() => onToggleGroup('conversations')}
            >
              <span>Workspaces</span>
            </button>
            <button
              type="button"
              className="kp-ag-head-icon"
              title="Add, attach, or clone workspace"
              aria-label="Add workspace"
              onClick={() => (onOpenWorkspaceOnboarding ? onOpenWorkspaceOnboarding() : onNavigateView('projects'))}
            >
              <Plus size={13} />
            </button>
          </div>

          {!collapsedGroups.conversations && (
            <div className="kp-ag-tree">
              {workspaceGroups.length === 0 ? (
                <button
                  type="button"
                  className="kp-ag-row muted"
                  onClick={() => (onOpenWorkspaceOnboarding ? onOpenWorkspaceOnboarding() : onNavigateView('projects'))}
                >
                  <span className="kp-ag-row-left">
                    <Plus size={13} />
                    <span>Add workspace</span>
                  </span>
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
                  const visibleItems = showAllItems ? group.missions : group.missions.slice(0, 5);
                  const hiddenCount = Math.max(0, group.missions.length - visibleItems.length);

                  return (
                    <div key={group.id} className="kp-ag-ws-node">
                      <div className={`kp-ag-ws-row ${isFocused ? 'focused' : ''}`}>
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
                          <span
                            className="kp-ag-chevron"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleWorkspaceTree(groupKey);
                            }}
                          >
                            {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                          </span>
                          {isCollapsed ? <Folder size={13} /> : <FolderOpen size={13} />}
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
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>

                      {!isCollapsed && (
                        <div className="kp-ag-ws-children">
                          {projectSessions.map((session) => (
                            <button
                              key={`pane-${session.id}`}
                              type="button"
                              className={`kp-ag-conv-row ${selectedSessionId === session.id ? 'active' : ''}`}
                              onClick={() => onFocusSession(session)}
                              title={`${session.title} · ${session.cliName}`}
                            >
                              <span
                                className={`kp-status-dot ok ${session.state === 'running' ? 'kp-ag-pulse' : ''}`}
                              />
                              <span className="kp-ag-truncate">{session.title}</span>
                              <span className="kp-ag-conv-meta cc-mono">{session.cliName.split(' ')[0]}</span>
                            </button>
                          ))}

                          {visibleItems.map((item) => {
                            const isCurrent =
                              (item.kind === 'workflow' && activeWorkflowId === item.id) ||
                              (item.kind === 'plan' && activePlanId === item.id) ||
                              (item.kind === 'chat' && activeStreamSessionId === item.id);
                            const tone = toneForStatus(item.status);
                            const isPinned = item.kind === 'chat' && Boolean(pinnedSessionIds?.has(item.id));
                            const isRenaming = item.kind === 'chat' && renamingId === item.id;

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
                                    className="cc-input"
                                    style={{ height: 24, fontSize: 11.5, padding: '0 6px', flex: 1 }}
                                    value={renameDraft}
                                    onChange={(e) => setRenameDraft(e.target.value)}
                                    autoFocus
                                  />
                                  <button type="submit" className="kp-ag-head-icon" aria-label="Save title">
                                    <Check size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    className="kp-ag-head-icon"
                                    aria-label="Cancel rename"
                                    onClick={() => setRenamingId(null)}
                                  >
                                    <X size={11} />
                                  </button>
                                </form>
                              );
                            }

                            return (
                              <div
                                key={`${item.kind}-${item.id}`}
                                className={`kp-ag-conv-wrap ${isCurrent ? 'active' : ''}`}
                              >
                                <button
                                  type="button"
                                  className={`kp-ag-conv-row ${isCurrent ? 'active' : ''}`}
                                  onClick={() => onOpenMission(item.kind, item.id)}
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
                                  />
                                  {isPinned && <Pin size={10} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
                                  <span className="kp-ag-truncate">{item.title}</span>
                                  <span className="kp-ag-conv-meta">{formatRelativeTime(item.timestamp)}</span>
                                </button>
                                {item.kind === 'chat' && (
                                  <div className="kp-ag-conv-actions">
                                    {onPinConversation && (
                                      <button
                                        type="button"
                                        className="kp-ag-conv-act"
                                        title={isPinned ? 'Unpin conversation' : 'Pin conversation'}
                                        aria-label={isPinned ? 'Unpin conversation' : 'Pin conversation'}
                                        onClick={() => void onPinConversation(item.id, !isPinned)}
                                      >
                                        <Pin size={10} />
                                      </button>
                                    )}
                                    {onRenameConversation && (
                                      <button
                                        type="button"
                                        className="kp-ag-conv-act"
                                        title="Rename conversation"
                                        aria-label="Rename conversation"
                                        onClick={() => {
                                          setRenamingId(item.id);
                                          setRenameDraft(item.title);
                                        }}
                                      >
                                        <Pencil size={10} />
                                      </button>
                                    )}
                                    {onForkConversation && (
                                      <button
                                        type="button"
                                        className="kp-ag-conv-act"
                                        title="Fork conversation"
                                        aria-label="Fork conversation"
                                        onClick={() => void onForkConversation(item.id, `${item.title} (Fork)`)}
                                      >
                                        <GitFork size={10} />
                                      </button>
                                    )}
                                    {onDeleteConversation && (
                                      <button
                                        type="button"
                                        className="kp-ag-conv-act danger"
                                        title="Delete conversation"
                                        aria-label="Delete conversation"
                                        onClick={() => void onDeleteConversation(item.id)}
                                      >
                                        <Trash2 size={10} />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              className="kp-ag-see-all"
                              onClick={() =>
                                setExpandedWorkspacesAll((prev) => ({ ...prev, [groupKey]: true }))
                              }
                            >
                              See all ({group.missions.length})
                            </button>
                          )}

                          {projectSessions.length === 0 && group.missions.length === 0 && (
                            <div className="kp-ag-ws-empty">No conversations</div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              <button
                type="button"
                className={`kp-ag-row ${isNavActive('parallel_grid') ? 'active' : ''}`}
                onClick={() => onSetCenterMode('parallel_grid')}
              >
                <span className="kp-ag-row-left">
                  <LayoutGrid size={14} />
                  <span>Playground</span>
                </span>
                {activeSessions.length > 0 && (
                  <span className="kp-ag-badge live">{activeSessions.length}</span>
                )}
              </button>
            </div>
          )}
        </section>

        {/* Collapsible Agents & Verticals (Kepler superpower, quiet by default) */}
        <section className="kp-ag-section" aria-label="Agents and verticals">
          <div className="kp-ag-section-head">
            <button
              type="button"
              className="kp-ag-section-toggle"
              aria-expanded={!collapsedGroups.specialists}
              onClick={() => onToggleGroup('specialists')}
            >
              {collapsedGroups.specialists ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
              <span>Agents</span>
              <span className="kp-ag-section-count">{agents.length + filteredVerticals.length}</span>
            </button>
            <button
              type="button"
              className="kp-ag-head-icon"
              title="Create or verticalize agent"
              aria-label="Create or verticalize agent"
              onClick={() => onOpenAgentStudio('agent')}
            >
              <Plus size={13} />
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
                    title={`${agent.name} · ${agent.model}`}
                  >
                    <Bot size={13} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />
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
                        <Play size={10} />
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
                          <span className="kp-ag-badge live">{liveCount}</span>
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
                            <Play size={10} />
                          </button>
                        )}
                      </span>
                    </div>

                    {isSelected && (
                      <div className="kp-ag-spec-cli-bar">
                        <Terminal size={11} style={{ color: 'var(--cc-text-3)', flexShrink: 0 }} />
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
                  {showAllVerticals ? 'Show less' : `All ${filteredVerticals.length} verticals`}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Expandable Back Office & Tools (hidden until clicked from bottom) */}
        {!collapsedGroups.backoffice && (
          <section className="kp-ag-section" aria-label="Workspace settings and back office">
            <div className="kp-ag-section-head">
              <button
                type="button"
                className="kp-ag-section-toggle"
                aria-expanded={true}
                onClick={() => onToggleGroup('backoffice')}
              >
                <ChevronDown size={11} />
                <span>Settings &amp; Back Office</span>
              </button>
            </div>
            <div className="kp-ag-tree">
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('herdr_fleet') ? 'active' : ''}`}
                onClick={() => onSetCenterMode('herdr_fleet')}
              >
                <span className="kp-ag-row-left"><Wrench size={13} /><span>Herdr CLIs</span></span>
                <span className="kp-ag-conv-meta">{herdrCatalog.length}</span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('editor') ? 'active' : ''}`}
                onClick={() => onSetCenterMode('editor')}
              >
                <span className="kp-ag-row-left"><Code2 size={13} /><span>Workspace Files</span></span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('verticals') ? 'active' : ''}`}
                onClick={() => onNavigateView('verticals')}
              >
                <span className="kp-ag-row-left"><Layers size={13} /><span>Verticals</span></span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('agents') ? 'active' : ''}`}
                onClick={() => onNavigateView('agents')}
              >
                <span className="kp-ag-row-left"><Bot size={13} /><span>Agent Fleet</span></span>
                <span className="kp-ag-conv-meta">{agents.length}</span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('repositories') ? 'active' : ''}`}
                onClick={() => onNavigateView('repositories')}
              >
                <span className="kp-ag-row-left"><FolderGit2 size={13} /><span>Repositories</span></span>
                <span className="kp-ag-conv-meta">{repositories.length}</span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('tasks') ? 'active' : ''}`}
                onClick={() => onNavigateView('tasks')}
              >
                <span className="kp-ag-row-left"><CheckSquare size={13} /><span>Tasks</span></span>
                <span className="kp-ag-conv-meta">{openTasksCount}</span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('runs') ? 'active' : ''}`}
                onClick={() => onNavigateView('runs')}
              >
                <span className="kp-ag-row-left"><Activity size={13} /><span>Runs</span></span>
                <span className="kp-ag-conv-meta">{runs.length}</span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('approvals') ? 'active' : ''}`}
                onClick={() => onNavigateView('approvals')}
              >
                <span className="kp-ag-row-left"><ShieldCheck size={13} /><span>Approvals</span></span>
                {attentionCount > 0 && <span className="kp-ag-badge warn">{attentionCount}</span>}
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('documents') ? 'active' : ''}`}
                onClick={() => onNavigateView('documents')}
              >
                <span className="kp-ag-row-left"><FileText size={13} /><span>Documents</span></span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('governance') ? 'active' : ''}`}
                onClick={() => onNavigateView('governance')}
              >
                <span className="kp-ag-row-left"><Sliders size={13} /><span>Governance</span></span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('governor') ? 'active' : ''}`}
                onClick={() => onNavigateView('governor')}
              >
                <span className="kp-ag-row-left"><Scale size={13} /><span>Governor</span></span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('workspace_tools') ? 'active' : ''}`}
                onClick={() => onSetCenterMode('workspace_tools')}
              >
                <span className="kp-ag-row-left"><Terminal size={13} /><span>Integrations</span></span>
              </button>
              <button
                type="button"
                className={`kp-ag-row ${isNavActive('overview') ? 'active' : ''}`}
                onClick={() => onNavigateView('overview')}
              >
                <span className="kp-ag-row-left"><LayoutDashboard size={13} /><span>Overview</span></span>
              </button>
            </div>
          </section>
        )}
      </div>

      {/* 3. Antigravity Signature Quiet Bottom Links (4 clean rows) */}
      <div className="kp-ag-bottom-stack" hidden={centerMode === 'editor' || centerMode === 'workflows'}>
        <button
          type="button"
          className={`kp-ag-row ${isNavActive('repo_study') ? 'active' : ''}`}
          onClick={() => onSetCenterMode('repo_study')}
        >
          <span className="kp-ag-row-left">
            <BookOpen size={14} />
            <span>Repo Study &amp; Lessons</span>
          </span>
        </button>

        <button
          type="button"
          className={`kp-ag-row ${isNavActive('brain') ? 'active' : ''}`}
          onClick={() => onNavigateView('brain')}
        >
          <span className="kp-ag-row-left">
            <Brain size={14} />
            <span>Brain</span>
          </span>
        </button>

        <button
          type="button"
          className={`kp-ag-row ${isNavActive('marketplace') || isNavActive('themes') ? 'active' : ''}`}
          onClick={() => onSetCenterMode('marketplace')}
        >
          <span className="kp-ag-row-left">
            <Store size={14} />
            <span>IDE Store</span>
          </span>
          {skillsCount > 0 && <span className="kp-ag-conv-meta">{skillsCount}</span>}
        </button>

        <button
          type="button"
          className={`kp-ag-row ${isNavActive('workflows') ? 'active' : ''}`}
          onClick={() => onSetCenterMode('workflows')}
        >
          <span className="kp-ag-row-left">
            <Workflow size={14} />
            <span>Workflows</span>
          </span>
        </button>

        <button
          type="button"
          className={`kp-ag-row ${!collapsedGroups.backoffice ? 'active' : ''}`}
          onClick={() => onToggleGroup('backoffice')}
        >
          <span className="kp-ag-row-left">
            <Settings size={14} />
            <span>Settings</span>
          </span>
          {collapsedGroups.backoffice ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
        </button>
      </div>

      {/* 4. Minimal Account Footer (IDE Theme Picker, zero binary Light/Dark switch) */}
      <div className="kp-left-footer kp-ag-account-footer">
        <div className="ag-user-footer">
          <div className="ag-user-ident" title={`${currentUser.name} · ${currentUser.role}`}>
            <span className="ag-avatar">{userInitials}</span>
            <span className="ag-user-name">{currentUser.name}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button
              type="button"
              className={`ag-icon-btn ${centerMode === 'themes' ? 'active' : ''}`}
              onClick={() => onSetCenterMode('themes')}
              aria-label="Themes"
              title={`Theme: ${activeTheme.name} — Browse Store Themes`}
            >
              <Palette size={13} />
            </button>
            {onLogout && (
              <button
                type="button"
                className="ag-icon-btn"
                onClick={onLogout}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
