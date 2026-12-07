import type { ReactElement } from 'react';
import { BookOpen, Brain, FileText } from 'lucide-react';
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
import { RepoStudyKnowledgeHub } from '../components/RepoStudyKnowledgeHub';
import type { MissionRuntimeBridge } from '../missionRuntimeTypes';
import { DocumentsGovernanceView } from './DocumentsGovernanceView';

export type KnowledgeHubTab = 'study' | 'documents' | 'memory';

interface KnowledgeHubViewProps {
  activeTab: KnowledgeHubTab;
  onTabChange: (tab: KnowledgeHubTab) => void;
  projects: Project[];
  repositories: Repository[];
  focusedProjectId?: string;
  documents: KnowledgeDocument[];
  memoryEntries: MemoryEntry[];
  verticals: EngineeringVertical[];
  modelRoutes: ModelRoute[];
  members: UserPublic[];
  integrations: IntegrationPublic[];
  policies: GovernancePolicy[];
  budgets: BudgetLimit[];
  auditLogs: AuditEvent[];
  currentUser: UserPublic;
  runtime: MissionRuntimeBridge;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function KnowledgeHubView({
  activeTab,
  onTabChange,
  projects,
  repositories,
  focusedProjectId,
  documents,
  memoryEntries,
  verticals,
  modelRoutes,
  members,
  integrations,
  policies,
  budgets,
  auditLogs,
  currentUser,
  runtime,
  onRefresh,
  onToast,
}: KnowledgeHubViewProps): ReactElement {
  const activeMemoryCount = memoryEntries.filter((m) => m.status !== 'invalidated').length;

  return (
    <div className="kp-view-page">
      <header className="kp-view-header">
        <div>
          <h1 className="kp-view-title">Knowledge &amp; Brain Memory</h1>
          <p className="kp-view-subtitle">
            Repository studies, architecture decision records, runbooks, and versioned Brain Memory shared across agents.
          </p>
        </div>
      </header>

      <div className="kp-hub-tabs" role="tablist" aria-label="Knowledge sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'study'}
          className={`kp-hub-tab ${activeTab === 'study' ? 'active' : ''}`}
          onClick={() => onTabChange('study')}
        >
          <BookOpen size={14} aria-hidden="true" />
          <span>Codebase Study</span>
          <span className="kp-hub-tab-count cc-num">{runtime.repoStudyReports.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'documents'}
          className={`kp-hub-tab ${activeTab === 'documents' ? 'active' : ''}`}
          onClick={() => onTabChange('documents')}
        >
          <FileText size={14} aria-hidden="true" />
          <span>Documents</span>
          <span className="kp-hub-tab-count cc-num">{documents.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'memory'}
          className={`kp-hub-tab ${activeTab === 'memory' ? 'active' : ''}`}
          onClick={() => onTabChange('memory')}
        >
          <Brain size={14} aria-hidden="true" />
          <span>Brain Memory</span>
          <span className="kp-hub-tab-count cc-num">{activeMemoryCount}</span>
        </button>
      </div>

      {activeTab === 'study' && (
        <RepoStudyKnowledgeHub
          hideHeader
          hideMemorySection
          projects={projects}
          repositories={repositories}
          focusedProjectId={focusedProjectId}
          memoryEntries={memoryEntries}
          reports={runtime.repoStudyReports}
          canWrite={runtime.canManage}
          onRefreshAll={onRefresh}
          onRefreshReports={runtime.onRefreshStore}
          onToast={onToast}
        />
      )}

      {(activeTab === 'documents' || activeTab === 'memory') && (
        <DocumentsGovernanceView
          mode="documents"
          hideHeader
          forcedKnowledgeTab={activeTab === 'memory' ? 'memory' : 'docs'}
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
      )}
    </div>
  );
}
