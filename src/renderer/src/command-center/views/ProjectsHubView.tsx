import type { ReactElement } from 'react';
import { FolderGit2, FolderKanban, ListChecks } from 'lucide-react';
import type {
  Agent,
  EngineeringVertical,
  KnowledgeDocument,
  Project,
  Repository,
  Task,
  UserPublic,
} from '../../../../shared/commandCenter';
import { ProjectsReposView } from './ProjectsReposView';
import { TasksView } from './TasksView';

export type ProjectsHubTab = 'projects' | 'repositories' | 'tasks';

interface ProjectsHubViewProps {
  activeTab: ProjectsHubTab;
  onTabChange: (tab: ProjectsHubTab) => void;
  projects: Project[];
  repositories: Repository[];
  tasks: Task[];
  documents: KnowledgeDocument[];
  members: UserPublic[];
  agents: Agent[];
  verticals: EngineeringVertical[];
  currentUser: UserPublic;
  focusedProjectId?: string;
  onProjectAction: (projectId: string, action: 'mission_control' | 'workflows' | 'brain') => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function ProjectsHubView({
  activeTab,
  onTabChange,
  projects,
  repositories,
  tasks,
  documents,
  members,
  agents,
  verticals,
  currentUser,
  focusedProjectId,
  onProjectAction,
  onRefresh,
  onToast,
}: ProjectsHubViewProps): ReactElement {
  const openTasksCount = tasks.filter((t) => t.status !== 'done').length;

  return (
    <div className="kp-view-page">
      <header className="kp-view-header">
        <div>
          <h1 className="kp-view-title">Projects &amp; Delivery</h1>
          <p className="kp-view-subtitle">
            Manage product workspaces, attached Git repositories, architecture intelligence, and engineering backlog.
          </p>
        </div>
      </header>

      <div className="kp-hub-tabs" role="tablist" aria-label="Projects sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'projects'}
          className={`kp-hub-tab ${activeTab === 'projects' ? 'active' : ''}`}
          onClick={() => onTabChange('projects')}
        >
          <FolderKanban size={14} aria-hidden="true" />
          <span>Projects</span>
          <span className="kp-hub-tab-count cc-num">{projects.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'repositories'}
          className={`kp-hub-tab ${activeTab === 'repositories' ? 'active' : ''}`}
          onClick={() => onTabChange('repositories')}
        >
          <FolderGit2 size={14} aria-hidden="true" />
          <span>Repositories</span>
          <span className="kp-hub-tab-count cc-num">{repositories.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'tasks'}
          className={`kp-hub-tab ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => onTabChange('tasks')}
        >
          <ListChecks size={14} aria-hidden="true" />
          <span>Tasks</span>
          <span className="kp-hub-tab-count cc-num">{openTasksCount}</span>
        </button>
      </div>

      {activeTab === 'projects' && (
        <ProjectsReposView
          key={focusedProjectId ?? 'project-space'}
          mode="projects"
          hideHeader
          projects={projects}
          focusedProjectId={focusedProjectId}
          onProjectAction={onProjectAction}
          repositories={repositories}
          tasks={tasks}
          documents={documents}
          members={members}
          verticals={verticals}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      )}

      {activeTab === 'repositories' && (
        <ProjectsReposView
          mode="repositories"
          hideHeader
          projects={projects}
          focusedProjectId={focusedProjectId}
          onProjectAction={onProjectAction}
          repositories={repositories}
          tasks={tasks}
          documents={documents}
          members={members}
          verticals={verticals}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      )}

      {activeTab === 'tasks' && (
        <TasksView
          hideHeader
          tasks={tasks}
          projects={projects}
          repositories={repositories}
          members={members}
          agents={agents}
          currentUser={currentUser}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      )}
    </div>
  );
}
