import type { ReactElement } from 'react';
import { AlertTriangle, Bell, CheckSquare, RefreshCw, ShieldAlert } from 'lucide-react';
import type {
  Approval,
  Incident,
  Project,
  TeamNotification,
  UserPublic,
} from '../../../../shared/commandCenter';
import { formatRelativeTime } from '../agentManagerHelpers';
import { EmptyStateCard, StepStateBadge } from '../components/UiStates';
import type { MissionRuntimeBridge } from '../missionRuntimeTypes';
import { ApprovalsInboxView } from './ApprovalsInboxView';

export type InboxHubTab = 'queue' | 'alerts' | 'incidents';

interface InboxHubViewProps {
  activeTab: InboxHubTab;
  onTabChange: (tab: InboxHubTab) => void;
  approvals: Approval[];
  incidents: Incident[];
  notifications: TeamNotification[];
  projects: Project[];
  currentUser: UserPublic;
  runtime: MissionRuntimeBridge;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function InboxHubView({
  activeTab,
  onTabChange,
  approvals,
  incidents,
  notifications,
  projects,
  currentUser,
  runtime,
  onRefresh,
  onToast,
}: InboxHubViewProps): ReactElement {
  const awaitingWorkflows = runtime.workflows.filter(
    (w) => w.currentStage === 'awaiting_authorization',
  );
  const pendingApprovalsCount = approvals.filter((a) => a.status === 'pending').length;
  const queueBadgeCount = awaitingWorkflows.length + pendingApprovalsCount;
  const unreadAlertsCount = notifications.filter((n) => !n.archived && !n.read).length;
  const openIncidentsCount = incidents.filter((i) => i.status !== 'resolved').length;
  const recentSignals = runtime.signals.slice(0, 10);

  return (
    <div className="kp-view-page">
      <header className="kp-view-header">
        <div>
          <h1 className="kp-view-title">Inbox &amp; Approvals</h1>
          <p className="kp-view-subtitle">
            Human-in-the-loop policy gates, unified approvals, operational alerts, and active incidents.
          </p>
        </div>
        <div className="kp-view-actions">
          <button
            type="button"
            className="cc-btn cc-btn-sm"
            disabled={runtime.busy}
            onClick={() => void Promise.all([runtime.onRefreshMission(), onRefresh()])}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <div className="kp-hub-tabs" role="tablist" aria-label="Inbox sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'queue'}
          className={`kp-hub-tab ${activeTab === 'queue' ? 'active' : ''}`}
          onClick={() => onTabChange('queue')}
        >
          <CheckSquare size={14} aria-hidden="true" />
          <span>Action Queue</span>
          <span className="kp-hub-tab-count cc-num">{queueBadgeCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'alerts'}
          className={`kp-hub-tab ${activeTab === 'alerts' ? 'active' : ''}`}
          onClick={() => onTabChange('alerts')}
        >
          <Bell size={14} aria-hidden="true" />
          <span>Alerts</span>
          <span className="kp-hub-tab-count cc-num">{unreadAlertsCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'incidents'}
          className={`kp-hub-tab ${activeTab === 'incidents' ? 'active' : ''}`}
          onClick={() => onTabChange('incidents')}
        >
          <AlertTriangle size={14} aria-hidden="true" />
          <span>Incidents</span>
          <span className="kp-hub-tab-count cc-num">{openIncidentsCount}</span>
        </button>
      </div>

      {activeTab === 'queue' && (
        <div className="cc-stack-md">
          {awaitingWorkflows.length > 0 && (
            <section className="cc-panel" aria-label="Workflows awaiting policy authorization">
              <div className="cc-panel-head">
                <div>
                  <h2 className="cc-panel-title">Awaiting Policy Authorization</h2>
                  <span className="cc-panel-sub">
                    Protected workflows paused at a human approval gate
                  </span>
                </div>
                <span className="kp-nav-badge warn cc-num">{awaitingWorkflows.length}</span>
              </div>
              <div className="cc-row-list">
                {awaitingWorkflows.map((wf) => (
                  <div key={wf.id} className="cc-row-item">
                    <div style={{ minWidth: 0 }}>
                      <div className="cc-row-title">{wf.title}</div>
                      <div className="cc-row-meta cc-num">
                        {wf.repositoryFullName} · Gate <span className="cc-mono">{wf.approvalId}</span> ·{' '}
                        {wf.stageHistory.length} steps
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="cc-btn cc-btn-sm"
                        onClick={() => runtime.onOpenMissionItem('workflow', wf.id)}
                      >
                        Open
                      </button>
                      {runtime.canApprove && (
                        <>
                          <button
                            type="button"
                            className="cc-btn cc-btn-primary cc-btn-sm"
                            disabled={runtime.busy}
                            onClick={() => void runtime.onAuthorizeWorkflow(wf.id, 'approve')}
                          >
                            Proceed
                          </button>
                          <button
                            type="button"
                            className="cc-btn cc-btn-danger cc-btn-sm"
                            disabled={runtime.busy}
                            onClick={() => void runtime.onAuthorizeWorkflow(wf.id, 'reject')}
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <ApprovalsInboxView
            mode="approvals"
            section="approvals"
            hideHeader
            approvals={approvals}
            incidents={incidents}
            notifications={notifications}
            projects={projects}
            currentUser={currentUser}
            onRefresh={onRefresh}
            onToast={onToast}
          />

          <section className="cc-panel" aria-label="Recent repository signals">
            <div className="cc-panel-head">
              <div>
                <h2 className="cc-panel-title">
                  Repository Signals (<span className="cc-num">{recentSignals.length}</span>)
                </h2>
                <span className="cc-panel-sub">
                  CI checks, CVE notices, and workspace drift captured by autonomous mandates
                </span>
              </div>
              <button
                type="button"
                className="cc-btn cc-btn-sm"
                onClick={runtime.onOpenMandates}
              >
                Configure Mandates
              </button>
            </div>
            {recentSignals.length === 0 ? (
              <EmptyStateCard
                icon={<ShieldAlert size={18} />}
                title="No repository signals yet"
                description="Assign a permanent mandate to monitor CI failures, CVEs, and drift automatically."
                actionLabel="Configure Mandates"
                onAction={runtime.onOpenMandates}
              />
            ) : (
              <div className="cc-row-list">
                {recentSignals.map((sig) => (
                  <div key={sig.id} className="cc-row-item">
                    <div style={{ minWidth: 0 }}>
                      <div className="cc-row-title">{sig.title}</div>
                      <div className="cc-row-meta">
                        <span className="cc-mono">{sig.source}</span> · {sig.status} ·{' '}
                        {formatRelativeTime(sig.detectedAt)}
                      </div>
                    </div>
                    <StepStateBadge
                      status={sig.severity === 'critical' || sig.severity === 'high' ? 'failed' : 'waiting_machine'}
                      detail={sig.severity}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'alerts' && (
        <ApprovalsInboxView
          mode="inbox"
          hideHeader
          approvals={approvals}
          incidents={incidents}
          notifications={notifications}
          projects={projects}
          currentUser={currentUser}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      )}

      {activeTab === 'incidents' && (
        <ApprovalsInboxView
          mode="approvals"
          section="incidents"
          hideHeader
          approvals={approvals}
          incidents={incidents}
          notifications={notifications}
          projects={projects}
          currentUser={currentUser}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      )}
    </div>
  );
}
