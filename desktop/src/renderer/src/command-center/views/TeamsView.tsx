import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Users } from 'lucide-react';
import type { Agent, Project, TeamMemberRole, TeamView } from '../../../../shared/commandCenter';
import { ApiError, api } from '../apiClient';
import { EmptyStateCard, ErrorStateCard, ViewSkeleton } from '../components/UiStates';

interface TeamsViewProps {
  projects: Project[];
  agents: Agent[];
}

const TEAM_ROLE_ORDER: readonly TeamMemberRole[] = ['coordinator', 'worker', 'reviewer', 'monitor'];

function roleLabel(role: TeamMemberRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function formatBudgetCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const sign = safe < 0 ? '-' : '';
  const absolute = Math.abs(safe);
  const euros = Math.trunc(absolute / 100).toLocaleString('en-IE');
  const remainder = String(absolute % 100).padStart(2, '0');
  return `${sign}€${euros}.${remainder}`;
}

export function TeamsView({ projects, agents }: TeamsViewProps): ReactElement {
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? '');
  const [teamView, setTeamView] = useState<TeamView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [missingTeam, setMissingTeam] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const agentNames = useMemo(
    () => new Map(agents.map((agent) => [agent.id, agent.name] as const)),
    [agents],
  );

  useEffect(() => {
    if (selectedProjectId && projects.some((project) => project.id === selectedProjectId)) return;
    setSelectedProjectId(projects[0]?.id ?? '');
  }, [projects, selectedProjectId]);

  useEffect(() => {
    if (!selectedProjectId) {
      setTeamView(null);
      setLoading(false);
      setError(null);
      setNotConfigured(false);
      setMissingTeam(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setNotConfigured(false);
    setMissingTeam(false);

    void api
      .getProjectTeam(selectedProjectId)
      .then((view) => {
        if (!active) return;
        setTeamView(view);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setTeamView(null);
        setLoading(false);
        if (err instanceof ApiError && err.status === 501) {
          setNotConfigured(true);
          return;
        }
        if (err instanceof ApiError && err.status === 404) {
          setMissingTeam(true);
          return;
        }
        setError(err instanceof Error ? err.message : 'Unable to load the project team');
      });

    return () => {
      active = false;
    };
  }, [selectedProjectId, reloadKey]);

  const retry = (): void => setReloadKey((key) => key + 1);

  return (
    <div className="cc-stack-md">
      <section className="cc-panel">
        <div className="cc-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 className="cc-panel-title">Project Team</h2>
            <span className="cc-panel-sub">
              The roster a project pins for its runs: coordinator, workers, reviewers and monitors.
            </span>
          </div>
          <label className="kp-field" style={{ minWidth: 220 }}>
            <span>Project</span>
            <select
              className="cc-select"
              aria-label="Select project team"
              value={selectedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
              disabled={projects.length === 0}
            >
              {projects.length === 0 ? (
                <option value="">No projects</option>
              ) : (
                projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name} ({project.key})
                  </option>
                ))
              )}
            </select>
          </label>
        </div>

        <div className="cc-panel-body cc-stack-sm">
          {projects.length === 0 ? (
            <EmptyStateCard
              icon={<Users size={18} />}
              title="No projects yet"
              description="Create a project first: its team is created with the project."
            />
          ) : loading ? (
            <ViewSkeleton shape="list" label="Loading project team" />
          ) : notConfigured ? (
            <EmptyStateCard
              icon={<Users size={18} />}
              title="Control plane not configured"
              description="The local Kepler server cannot read the project team until a control plane is configured."
            />
          ) : missingTeam ? (
            <EmptyStateCard
              icon={<Users size={18} />}
              title="No team for this project yet"
              description="This project has no roster on the control plane. Create the team in the control plane to see its members here."
            />
          ) : error ? (
            <ErrorStateCard message={error} onRetry={retry} />
          ) : !teamView || teamView.members.length === 0 ? (
            <EmptyStateCard
              icon={<Users size={18} />}
              title="This team has no members"
              description="The team exists but its current version has an empty roster."
            />
          ) : (
            <>
              <div className="cc-row-meta" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <span>
                  Team version <strong className="cc-num">v{teamView.team.current_version}</strong>
                </span>
                <span className="cc-mono">{teamView.team.id}</span>
                <span className="cc-mono">{teamView.team.project_id}</span>
              </div>

              <div className="kp-table-wrap">
                <table className="cc-table">
                  <thead>
                    <tr>
                      <th>Agent</th>
                      <th>Role</th>
                      <th>Vertical</th>
                      <th>Budget</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...teamView.members]
                      .sort(
                        (a, b) =>
                          TEAM_ROLE_ORDER.indexOf(a.role) - TEAM_ROLE_ORDER.indexOf(b.role) ||
                          a.agent_id.localeCompare(b.agent_id),
                      )
                      .map((member) => (
                        <tr key={`${member.role}:${member.agent_id}:${member.vertical}`}>
                          <td>
                            <div style={{ fontWeight: 500 }}>
                              {agentNames.get(member.agent_id) ?? (member.agent_id || 'Unassigned agent')}
                            </div>
                            <div className="cc-row-meta cc-mono">{member.agent_id}</div>
                          </td>
                          <td>{roleLabel(member.role)}</td>
                          <td className="cc-mono">{member.vertical || '—'}</td>
                          <td className="cc-mono">{formatBudgetCents(member.budget_limit_cents)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
