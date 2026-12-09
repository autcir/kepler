import { useState, type ReactElement } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FolderGit2,
  GitPullRequest,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { OverviewSummary } from '../../../../shared/commandCenter';
import { sliceWithShowMore } from '../uiPrimitives';
import { EmptyStateCard, ListShowMore, StepStateBadge, ViewSkeleton } from '../components/UiStates';

interface OverviewViewProps {
  overview: OverviewSummary | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (view: string) => void;
  onQuickAction: (kind: 'project' | 'repo' | 'task' | 'approval' | 'incident') => void;
}

function statusClass(status: string): string {
  if (status === 'connected' || status === 'succeeded' || status === 'success' || status === 'approved') return 'ok';
  if (status === 'failed' || status === 'failure' || status === 'error' || status === 'sev1' || status === 'sev2') return 'danger';
  if (status === 'running' || status === 'in_progress') return 'accent';
  if (status === 'awaiting_approval' || status === 'pending' || status === 'warning') return 'warn';
  return '';
}

export function OverviewView({
  overview,
  loading,
  onRefresh,
  onNavigate,
  onQuickAction,
}: OverviewViewProps): ReactElement {
  const [activityLimit, setActivityLimit] = useState(10);

  if (loading && !overview) {
    return (
      <div className="kp-view-page">
        <header className="kp-view-header">
          <div>
            <h1 className="kp-view-title">Overview</h1>
            <p className="kp-view-subtitle">Loading workspace activity, approvals, and live agent runs.</p>
          </div>
        </header>
        <ViewSkeleton shape="overview" />
      </div>
    );
  }

  const c = overview?.counts ?? {
    activeProjects: 0,
    connectedRepositories: 0,
    openTasks: 0,
    blockedTasks: 0,
    activeRuns: 0,
    failedRuns: 0,
    pendingApprovals: 0,
    openPullRequests: 0,
    failedWorkflows: 0,
    activeIncidents: 0,
    unreadNotifications: 0,
  };

  const waitingOnHumanCount =
    c.pendingApprovals + c.activeIncidents + c.blockedTasks + c.openPullRequests;
  const runningCount = c.activeRuns + (overview?.recentDeployments.filter((w) => w.status === 'in_progress' || w.status === 'queued').length ?? 0);
  const connectedIntegrations = (overview?.integrations ?? []).filter((i) => i.status === 'connected').length;

  const recentRuns = overview?.recentRuns ?? [];
  const recentAudit = overview?.recentAudit ?? [];
  const auditSlice = sliceWithShowMore(recentAudit, activityLimit);

  return (
    <div className="kp-view-page">
      <header className="kp-view-header">
        <div>
          <h1 className="kp-view-title">Overview</h1>
          <p className="kp-view-subtitle">
            What needs a person right now and what is running across your workspace.
          </p>
        </div>
        <div className="kp-view-actions">
          <button type="button" className="cc-btn" onClick={onRefresh}>
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button type="button" className="cc-btn" onClick={() => onQuickAction('task')}>
            New Task
          </button>
          <button type="button" className="cc-btn cc-btn-primary" onClick={() => onQuickAction('repo')}>
            <FolderGit2 size={14} aria-hidden="true" />
            <span>Connect Repo</span>
          </button>
        </div>
      </header>

      {/* 5-Second Glance: Two Primary Cards (Needs Attention vs Running Now) */}
      <section className="kp-overview-grid" aria-label="Workspace status summary">
        <article className={`kp-overview-card ${waitingOnHumanCount > 0 ? 'kp-overview-card--attention' : ''}`}>
          <div className="kp-overview-card-head">
            <div>
              <h2 className="kp-overview-card-title">
                <ShieldAlert size={16} aria-hidden="true" />
                <span>Waiting on a person</span>
              </h2>
              <p className="kp-overview-card-sub">
                {waitingOnHumanCount > 0
                  ? `${waitingOnHumanCount} item${waitingOnHumanCount === 1 ? '' : 's'} need human sign-off, review, or unblock.`
                  : 'All approvals, incidents, and pull requests are clear.'}
              </p>
            </div>
            <span className="kp-overview-count cc-num">{waitingOnHumanCount}</span>
          </div>

          <div className="kp-overview-summary-strip">
            <button type="button" className="kp-overview-stat-btn" onClick={() => onNavigate('approvals')}>
              <span className="kp-overview-stat-val cc-num">{c.pendingApprovals}</span>
              <span className="kp-overview-stat-lbl">Approvals</span>
            </button>
            <button type="button" className="kp-overview-stat-btn" onClick={() => onNavigate('approvals')}>
              <span className="kp-overview-stat-val cc-num">{c.activeIncidents}</span>
              <span className="kp-overview-stat-lbl">Incidents</span>
            </button>
            <button type="button" className="kp-overview-stat-btn" onClick={() => onNavigate('tasks')}>
              <span className="kp-overview-stat-val cc-num">{c.blockedTasks}</span>
              <span className="kp-overview-stat-lbl">Blocked tasks</span>
            </button>
            <button type="button" className="kp-overview-stat-btn" onClick={() => onNavigate('repositories')}>
              <span className="kp-overview-stat-val cc-num">{c.openPullRequests}</span>
              <span className="kp-overview-stat-lbl">Open PRs</span>
            </button>
          </div>

          {waitingOnHumanCount === 0 ? (
            <EmptyStateCard
              title="Nothing waiting on you"
              description="Approval requests, incidents, blocked tasks, and open pull requests will surface here."
              actionLabel="Declare Incident"
              onAction={() => onQuickAction('incident')}
            />
          ) : (
            <div className="cc-row-list">
              {(overview?.pendingApprovals ?? []).slice(0, 4).map((apr) => (
                <div className="cc-row-item" key={apr.id}>
                  <div>
                    <div className="cc-row-title">{apr.title}</div>
                    <div className="cc-row-meta">
                      {apr.type.replaceAll('_', ' ')} · {apr.resource} · by {apr.requesterName}
                    </div>
                  </div>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <StepStateBadge status="blocked" detail={apr.riskLevel} />
                    <button type="button" className="cc-btn cc-btn-sm" onClick={() => onNavigate('approvals')}>
                      Review
                    </button>
                  </div>
                </div>
              ))}
              {(overview?.activeIncidents ?? []).slice(0, 3).map((inc) => (
                <div className="cc-row-item" key={inc.id}>
                  <div>
                    <div className="cc-row-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <AlertTriangle size={13} style={{ color: 'var(--cc-danger)' }} aria-hidden="true" />
                      <span className="cc-mono">{inc.severity.toUpperCase()}</span>
                      <span>{inc.title}</span>
                    </div>
                    <div className="cc-row-meta">{inc.status} · {inc.impact || inc.summary || 'No impact statement yet'}</div>
                  </div>
                  <button type="button" className="cc-btn cc-btn-sm" onClick={() => onNavigate('approvals')}>
                    Open
                  </button>
                </div>
              ))}
              {(overview?.blockedTasks ?? []).slice(0, 3).map((task) => (
                <div className="cc-row-item" key={task.id}>
                  <div>
                    <div className="cc-row-title">
                      <span className="cc-mono" style={{ color: 'var(--cc-text-3)', marginRight: 6 }}>{task.key}</span>
                      {task.title}
                    </div>
                    <div className="cc-row-meta">
                      Blocked{task.blockedBy ? ` by ${task.blockedBy}` : ''}{task.blockedReason ? ` · ${task.blockedReason}` : ''}
                    </div>
                  </div>
                  <StepStateBadge status="blocked" />
                </div>
              ))}
              {(overview?.openPullRequests ?? []).slice(0, 3).map((pr) => (
                <div className="cc-row-item" key={`${pr.repositoryId}-${pr.number}`}>
                  <div>
                    <div className="cc-row-title">
                      <GitPullRequest size={13} style={{ marginRight: 6, verticalAlign: 'middle' }} aria-hidden="true" />
                      <a href={pr.url} target="_blank" rel="noopener noreferrer" className="cc-link">
                        #{pr.number} {pr.title} <ArrowUpRight size={12} style={{ verticalAlign: 'middle' }} aria-hidden="true" />
                      </a>
                    </div>
                    <div className="cc-row-meta">
                      <span className="cc-mono">{pr.repoFullName}</span> · {pr.headRef} to {pr.baseRef} · by {pr.author}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="kp-overview-card">
          <div className="kp-overview-card-head">
            <div>
              <h2 className="kp-overview-card-title">
                <Activity size={16} aria-hidden="true" />
                <span>Running now</span>
              </h2>
              <p className="kp-overview-card-sub">
                {runningCount > 0
                  ? `${runningCount} active execution${runningCount === 1 ? '' : 's'} across ${c.activeProjects} project${c.activeProjects === 1 ? '' : 's'}.`
                  : `${c.activeProjects} projects, ${c.connectedRepositories} repos, and ${connectedIntegrations} connected services ready.`}
              </p>
            </div>
            <span className="kp-overview-count cc-num">{runningCount}</span>
          </div>

          <div className="kp-overview-summary-strip">
            <button type="button" className="kp-overview-stat-btn" onClick={() => onNavigate('runs')}>
              <span className="kp-overview-stat-val cc-num">{c.activeRuns}</span>
              <span className="kp-overview-stat-lbl">Active runs</span>
            </button>
            <button type="button" className="kp-overview-stat-btn" onClick={() => onNavigate('tasks')}>
              <span className="kp-overview-stat-val cc-num">{c.openTasks}</span>
              <span className="kp-overview-stat-lbl">Open tasks</span>
            </button>
            <button type="button" className="kp-overview-stat-btn" onClick={() => onNavigate('projects')}>
              <span className="kp-overview-stat-val cc-num">{c.activeProjects}</span>
              <span className="kp-overview-stat-lbl">Projects</span>
            </button>
            <button type="button" className="kp-overview-stat-btn" onClick={() => onNavigate('governance')}>
              <span className="kp-overview-stat-val cc-num">
                {connectedIntegrations}/{(overview?.integrations ?? []).length}
              </span>
              <span className="kp-overview-stat-lbl">Services live</span>
            </button>
          </div>

          {recentRuns.length === 0 && (overview?.recentDeployments ?? []).length === 0 ? (
            <EmptyStateCard
              title="No active runs"
              description="Start a conversation or dispatch a run from Agents to see live execution here."
              actionLabel="Open Agents"
              onAction={() => onNavigate('agents')}
            />
          ) : (
            <div className="cc-row-list">
              {recentRuns.slice(0, 5).map((run) => (
                <div className="cc-row-item" key={run.id}>
                  <div>
                    <div className="cc-row-title">
                      <span className="cc-mono" style={{ color: 'var(--cc-text-3)', marginRight: 6 }}>{run.id}</span>
                      {run.summary}
                    </div>
                    <div className="cc-row-meta">
                      {run.provider} · by {run.triggeredBy} · {new Date(run.startedAt).toLocaleString()}
                    </div>
                  </div>
                  <StepStateBadge status={run.status} />
                </div>
              ))}
              {(overview?.recentDeployments ?? []).slice(0, 3).map((wf) => (
                <div className="cc-row-item" key={`${wf.repositoryId}-${wf.id}`}>
                  <div>
                    <div className="cc-row-title">
                      <a href={wf.url} target="_blank" rel="noopener noreferrer" className="cc-link">
                        {wf.name}
                      </a>
                    </div>
                    <div className="cc-row-meta">
                      <span className="cc-mono">{wf.repoFullName}</span> · {wf.branch} · <span className="cc-mono">{wf.commitSha}</span>
                    </div>
                  </div>
                  <span className={`cc-status ${statusClass(wf.conclusion || wf.status)}`}>
                    {wf.conclusion === 'success' ? (
                      <CheckCircle2 size={13} aria-hidden="true" />
                    ) : wf.conclusion === 'failure' ? (
                      <XCircle size={13} aria-hidden="true" />
                    ) : (
                      <span className="cc-status-dot" aria-hidden="true" />
                    )}
                    {wf.conclusion || wf.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* Connector Health & Recent Audit Activity */}
      <div className="cc-grid-2">
        <section className="cc-panel" aria-label="Control plane health">
          <div className="cc-panel-head">
            <div>
              <h2 className="cc-panel-title">Control Plane &amp; Integration Health</h2>
              <span className="cc-panel-sub">Verified server-side connector statuses</span>
            </div>
            <button type="button" className="cc-btn cc-btn-sm" onClick={() => onNavigate('governance')}>
              Configure
            </button>
          </div>
          {(overview?.integrations ?? []).length === 0 ? (
            <EmptyStateCard
              title="No connectors configured"
              description="Configure GitHub, OpenHands, or MCP servers in Governance to see live health checks."
              actionLabel="Open Governance"
              onAction={() => onNavigate('governance')}
            />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(195px, 100%), 1fr))' }}>
              {(overview?.integrations ?? []).map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '10px 14px',
                    borderRight: '1px solid var(--cc-border)',
                    borderBottom: '1px solid var(--cc-border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ fontWeight: 500, fontSize: 12.5 }}>{item.name}</span>
                    <span className="cc-mono" style={{ fontSize: 11, color: 'var(--cc-text-3)' }}>{item.tier}</span>
                  </div>
                  <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className={`cc-status ${statusClass(item.status)}`}>
                      <span className="cc-status-dot" aria-hidden="true" />
                      {item.status.replaceAll('_', ' ')}
                    </span>
                    {item.lastLatencyMs !== undefined && (
                      <span className="cc-mono" style={{ fontSize: 11, color: 'var(--cc-text-3)' }}>
                        {item.lastLatencyMs}ms
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="cc-panel" aria-label="Recent audit activity">
          <div className="cc-panel-head">
            <div>
              <h2 className="kp-panel-title cc-panel-title">Recent Audit Activity</h2>
              <span className="cc-panel-sub">Append-only governance log</span>
            </div>
            <button type="button" className="cc-btn cc-btn-sm" onClick={() => onNavigate('governance')}>
              Full Audit Log
            </button>
          </div>
          {auditSlice.visible.length > 0 ? (
            <>
              <div className="cc-row-list">
                {auditSlice.visible.map((ev) => (
                  <div className="cc-row-item" key={ev.id}>
                    <div>
                      <div className="cc-row-title">
                        <span className="cc-mono" style={{ fontSize: 12 }}>{ev.action}</span> · {ev.actorEmail}
                      </div>
                      <div className="cc-row-meta">{ev.details}</div>
                    </div>
                    <span className={`cc-status ${ev.outcome === 'success' ? 'ok' : 'danger'}`}>
                      <span className="cc-status-dot" aria-hidden="true" />
                      {ev.outcome}
                    </span>
                  </div>
                ))}
              </div>
              <ListShowMore
                remaining={auditSlice.remaining}
                total={auditSlice.total}
                onShowMore={() => setActivityLimit((n) => n + 10)}
              />
            </>
          ) : (
            <EmptyStateCard
              title="No audit events yet"
              description="Workspace actions will be logged immutably here."
              actionLabel="Open Governance"
              onAction={() => onNavigate('governance')}
            />
          )}
        </section>
      </div>
    </div>
  );
}
