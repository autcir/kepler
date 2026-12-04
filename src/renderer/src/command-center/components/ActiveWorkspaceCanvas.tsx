import { useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  FolderGit2,
  Layers,
  Plus,
  Sparkles,
  Store,
  Terminal,
} from 'lucide-react';
import type {
  Agent,
  EngineeringVertical,
  HerdrCliProfile,
  HerdrSession,
  Project,
  Repository,
} from '../../../../shared/commandCenter';
import { api } from '../apiClient';
import {
  formatRelativeTime,
  humanStatus,
  toneForStatus,
  type WorkspaceMissionItem,
} from '../agentManagerHelpers';
import type { AgentStudioMode } from './AgentVerticalizerModal';

export interface ActiveWorkspaceCanvasProps {
  currentProject: Project | null;
  projects: Project[];
  repositories: Repository[];
  agents?: Agent[];
  verticals?: EngineeringVertical[];
  verticalCliBindings?: Record<string, string>;
  selectedVertical: EngineeringVertical | null;
  activeCli: HerdrCliProfile | null;
  recentMissions: Array<WorkspaceMissionItem & { workspaceName?: string }>;
  activeSessions: HerdrSession[];
  starters: Array<{ label: string; prompt: string }>;
  dockProjectId: string;
  dockRepoId: string;
  busy: boolean;
  canManage: boolean;
  skillsCount: number;
  activeMcpCount?: number;
  activePluginCount?: number;
  bestPracticesCount?: number;
  composerElement: ReactNode;
  mcpOptionsElement?: ReactNode;
  onChangeDockProject: (projectId: string) => void;
  onChangeDockRepo: (repoId: string) => void;
  onSelectVertical?: (verticalId: string) => void;
  onQuickLaunchAgent?: (agent: Agent) => void;
  onSelectStarter: (prompt: string) => void;
  onOpenMission: (kind: 'workflow' | 'plan' | 'chat', id: string) => void;
  onFocusSession: (session: HerdrSession) => void;
  onSpawnSquad: () => void;
  onOpenAgentStudio: (mode: AgentStudioMode) => void;
  onOpenMarket: () => void;
  onOpenRepoStudy?: () => void;
  onOpenParallelGrid: () => void;
  onProjectCreated: (project: Project) => void;
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function ActiveWorkspaceCanvas({
  currentProject,
  projects,
  repositories,
  recentMissions,
  activeSessions,
  starters,
  dockProjectId,
  dockRepoId,
  skillsCount,
  activeMcpCount = 0,
  activePluginCount = 0,
  bestPracticesCount = 0,
  composerElement,
  mcpOptionsElement,
  onChangeDockProject,
  onChangeDockRepo,
  onSelectStarter,
  onOpenMission,
  onFocusSession,
  onOpenAgentStudio,
  onOpenMarket,
  onOpenRepoStudy,
  onProjectCreated,
  onRefreshAll,
  onToast,
}: ActiveWorkspaceCanvasProps): ReactElement {
  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [submittingProject, setSubmittingProject] = useState(false);

  const projectRepos = currentProject
    ? repositories.filter((r) => r.projectId === currentProject.id)
    : repositories;

  async function handleCreateProject(e: FormEvent): Promise<void> {
    e.preventDefault();
    const name = newProjectName.trim();
    if (name.length < 2) return;
    setSubmittingProject(true);
    try {
      const res = await api.createProject({ name, environment: 'staging' });
      setNewProjectName('');
      setCreatingProject(false);
      await onRefreshAll();
      onProjectCreated(res.project);
      onToast(`Workspace "${res.project.name}" created.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create workspace');
    } finally {
      setSubmittingProject(false);
    }
  }

  return (
    <div className="kp-ag-stage">
      <div className="kp-ag-stage-inner">
        {/* Authentic Google Antigravity Clean Centered Header */}
        <section className="kp-ag-hero" aria-label="Start new conversation">
          <h1 className="kp-ag-headline">
            <span>Start new conversation in</span>{' '}
            {projects.length > 0 ? (
              <select
                aria-label="Workspace"
                className="kp-ag-hero-select"
                value={dockProjectId || currentProject?.id || ''}
                onChange={(e) => {
                  if (e.target.value === '__new__') {
                    setCreatingProject(true);
                  } else {
                    onChangeDockProject(e.target.value);
                  }
                }}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                <option value="__new__">+ New workspace…</option>
              </select>
            ) : (
              <button
                type="button"
                className="kp-ag-hero-add"
                onClick={() => setCreatingProject(true)}
              >
                <Plus size={16} />
                <span>workspace</span>
              </button>
            )}
          </h1>

          {projectRepos.length > 0 && (
            <div className="kp-ag-repo-row">
              <select
                aria-label="Repository"
                className="ag-inline-select"
                value={dockRepoId}
                onChange={(e) => onChangeDockRepo(e.target.value)}
              >
                <option value="">All repositories</option>
                {projectRepos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName} ({r.defaultBranch})
                  </option>
                ))}
              </select>
            </div>
          )}

          {creatingProject && (
            <form className="kp-inline-form kp-ag-new-ws-form" onSubmit={(e) => void handleCreateProject(e)}>
              <input
                aria-label="New workspace name"
                className="cc-input"
                placeholder="Workspace name…"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                required
                minLength={2}
                autoFocus
              />
              <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm" disabled={submittingProject}>
                {submittingProject ? 'Creating…' : 'Create'}
              </button>
              <button type="button" className="cc-btn cc-btn-sm" onClick={() => setCreatingProject(false)}>
                Cancel
              </button>
            </form>
          )}
        </section>

        {/* Single Unified Antigravity Composer Surface (Zero Double-Boxing) */}
        <section className="kp-ag-composer-wrap" aria-label="Agent chat composer">
          {composerElement}
          {mcpOptionsElement}
          <div className="kp-ag-quick-strip" aria-label="Workspace dynamic tools">
            <span className="kp-ag-stack-meta">
              {skillsCount} skills · {activeMcpCount} MCP · {activePluginCount} plugins · {bestPracticesCount} Brain lessons
            </span>
            <div className="kp-ag-quick-links">
              {onOpenRepoStudy && (
                <button type="button" className="kp-ag-subtle-btn" onClick={onOpenRepoStudy}>
                  <BookOpen size={11} />
                  <span>Study Codebase &amp; Lessons</span>
                </button>
              )}
              <button type="button" className="kp-ag-subtle-btn" onClick={onOpenMarket}>
                <Store size={11} />
                <span>IDE Store</span>
              </button>
              <button type="button" className="kp-ag-subtle-btn" onClick={() => onOpenAgentStudio('agent')}>
                <Bot size={11} />
                <span>Custom Agents</span>
              </button>
            </div>
          </div>
        </section>

        {/* Quiet 3-Item Starter Suggestions */}
        {starters.length > 0 && (
          <div className="kp-ag-starter-pills" aria-label="Suggested prompts">
            {starters.slice(0, 3).map((starter) => (
              <button
                key={starter.label}
                type="button"
                className="kp-ag-starter-chip"
                onClick={() => onSelectStarter(starter.prompt)}
                title={starter.prompt}
              >
                <span>{starter.label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Recent Conversations (Only shown when conversations or sessions exist) */}
        {(recentMissions.length > 0 || activeSessions.length > 0) && (
          <section className="kp-ag-threads" aria-label="Recent conversations">
            <div className="kp-section-kicker">
              <span>Recent</span>
            </div>

            <div className="kp-ag-thread-list">
              {activeSessions.slice(0, 3).map((session) => (
                <button
                  key={`sess-${session.id}`}
                  type="button"
                  className="kp-ag-thread-row"
                  onClick={() => onFocusSession(session)}
                >
                  <div className="kp-ag-thread-main">
                    <Terminal size={14} style={{ color: 'var(--cc-ok)', flexShrink: 0 }} />
                    <span className="kp-ag-thread-title">{session.title}</span>
                  </div>
                  <div className="kp-ag-thread-right">
                    <span className="cc-mono" style={{ fontSize: 11, color: 'var(--cc-text-3)' }}>
                      {session.cliName}
                    </span>
                    <ArrowRight size={13} style={{ color: 'var(--cc-text-3)' }} />
                  </div>
                </button>
              ))}

              {recentMissions.slice(0, 4).map((m) => (
                <button
                  key={`miss-${m.kind}-${m.id}`}
                  type="button"
                  className="kp-ag-thread-row"
                  onClick={() => onOpenMission(m.kind, m.id)}
                >
                  <div className="kp-ag-thread-main">
                    {m.kind === 'chat' ? (
                      <Sparkles size={14} style={{ color: 'var(--cc-text-3)', flexShrink: 0 }} />
                    ) : m.kind === 'plan' ? (
                      <Layers size={14} style={{ color: 'var(--cc-text-3)', flexShrink: 0 }} />
                    ) : (
                      <FolderGit2 size={14} style={{ color: 'var(--cc-text-3)', flexShrink: 0 }} />
                    )}
                    <span className="kp-ag-thread-title">{m.title}</span>
                  </div>
                  <div className="kp-ag-thread-right">
                    <span className={`ag-status ${toneForStatus(m.status)}`}>{humanStatus(m.status)}</span>
                    <span style={{ fontSize: 11, color: 'var(--cc-text-3)' }}>{formatRelativeTime(m.timestamp)}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
