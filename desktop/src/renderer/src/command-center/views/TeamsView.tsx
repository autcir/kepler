import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { BorderBeam } from 'border-beam';
import { ThinkingOrb } from 'thinking-orbs';
import { ServerOff, ShieldQuestion, UserRound, Users, UsersRound } from 'lucide-react';
import type { Agent, Project, TeamView } from '../../../../shared/commandCenter';
import { ApiError, api } from '../apiClient';
import {
  AffectUiScope,
  Badge,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  EmptyState,
  Loading,
  SegmentedControl,
  Separator,
  Skeleton,
  useCommandCenterMode,
} from '../../affectui';
import { AgentFace } from '../components/AgentFace';
import { ErrorStateCard } from '../components/UiStates';
import { agentFaceState } from '../agentFace';
import {
  TEAM_ROLE_ORDER,
  countByRole,
  filterMembers,
  formatBudgetCents,
  roleLabel,
  roleTone,
  shownFilter,
  sortMembers,
  type RoleFilter,
} from '../teamsRoster';
import './teamsView.css';

interface TeamsViewProps {
  projects: Project[];
  agents: Agent[];
}

/** The registry a run pins: who coordinates, who works, who reviews, who watches. */
export function TeamsView({ projects, agents }: TeamsViewProps): ReactElement {
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? '');
  const [teamView, setTeamView] = useState<TeamView | null>(null);
  const [loading, setLoading] = useState(projects.length > 0);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [missingTeam, setMissingTeam] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const agentNames = useMemo(
    () => new Map(agents.map((agent) => [agent.id, agent.name] as const)),
    [agents],
  );
  const agentsById = useMemo(() => new Map(agents.map((agent) => [agent.id, agent] as const)), [agents]);
  const mode = useCommandCenterMode();

  useEffect(() => {
    if (selectedProjectId && projects.some((project) => project.id === selectedProjectId)) return;
    setSelectedProjectId(projects[0]?.id ?? '');
  }, [projects, selectedProjectId]);

  useEffect(() => {
    setRoleFilter('all');
  }, [selectedProjectId]);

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

  const roster = useMemo(() => sortMembers(teamView?.members ?? []), [teamView]);
  const counts = useMemo(() => countByRole(roster), [roster]);
  const filter = shownFilter(roleFilter, counts);
  const visible = useMemo(() => filterMembers(roster, filter), [roster, filter]);

  const filterOptions = [
    { value: 'all' as RoleFilter, label: 'All', count: counts.all },
    ...TEAM_ROLE_ORDER.map((role) => ({
      value: role as RoleFilter,
      label: roleLabel(role),
      count: counts[role],
      disabled: counts[role] === 0,
    })),
  ];

  const showRoster = !loading && !error && !notConfigured && !missingTeam && roster.length > 0;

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

        <div className="cc-panel-body">
          <AffectUiScope className="kp-team">
            {projects.length === 0 ? (
              <EmptyState
                bare
                icon={<Users size={20} />}
                title="No projects yet"
                text="Create a project first: its team is created with the project."
              />
            ) : loading ? (
              <Loading className="kp-team-grid" label="Loading the project team">
                {[0, 1, 2, 3].map((key) => (
                  <div key={key} className="kp-team-card is-skeleton">
                    <Skeleton width={32} height={32} radius={8} />
                    <Skeleton width="60%" height={13} />
                    <Skeleton width="85%" height={11} />
                    <Skeleton width="40%" height={11} />
                  </div>
                ))}
              </Loading>
            ) : notConfigured ? (
              <EmptyState
                bare
                icon={<ServerOff size={20} />}
                title="Control plane not configured"
                text="The desktop cannot read the project team until KEPLER_CONTROL_PLANE_URL and KEPLER_DESKTOP_CREDENTIAL are set on the local server."
              />
            ) : missingTeam ? (
              <EmptyState
                bare
                icon={<UsersRound size={20} />}
                title="No team for this project yet"
                text="This project has no roster on the control plane. Create the team there and its members show up here."
              />
            ) : error ? (
              <ErrorStateCard message={error} onRetry={retry} />
            ) : !teamView ? (
              <EmptyState
                bare
                icon={<ShieldQuestion size={20} />}
                title="Nothing to show"
                text="The control plane answered with no team. Reload from the project selector."
              />
            ) : roster.length === 0 ? (
              <EmptyState
                bare
                icon={<UserRound size={20} />}
                title="This team has no members"
                text="The team exists but its current version has an empty roster."
              />
            ) : null}

            {showRoster && teamView && (
              <>
                <div className="kp-team-summary">
                  <Badge tone="neutral" dot>
                    Team v{teamView.team.current_version}
                  </Badge>
                  <span className="kp-team-id" title={teamView.team.id}>
                    team {teamView.team.id}
                  </span>
                  <span className="kp-team-id" title={teamView.team.project_id}>
                    project {teamView.team.project_id}
                  </span>
                </div>

                <SegmentedControl
                  aria-label="Filter the roster by role"
                  size="sm"
                  options={filterOptions}
                  value={filter}
                  onChange={setRoleFilter}
                />

                <Separator label={`Members · ${visible.length}`} />

                <ul className="kp-team-grid">
                  {visible.map((member) => {
                    const name = agentNames.get(member.agent_id) || 'Unassigned agent';
                    const agent = agentsById.get(member.agent_id);
                    const live = agentFaceState(agent?.status) === 'working';
                    const card = (
                      <Card className="kp-team-card">
                        <CardHeader
                          title={name}
                          description={member.vertical || 'No vertical assigned'}
                          icon={
                            <AgentFace
                              id={member.agent_id || `unassigned:${member.role}:${member.vertical}`}
                              name={name}
                              status={agent?.status}
                              size={40}
                              theme={mode}
                            />
                          }
                          action={<Badge tone={roleTone(member.role)}>{roleLabel(member.role)}</Badge>}
                        />
                        <CardContent>
                          <dl className="kp-team-facts">
                            <dt>Budget</dt>
                            <dd className="cc-mono">{formatBudgetCents(member.budget_limit_cents)}</dd>
                          </dl>
                        </CardContent>
                        <CardFooter>
                          {live ? (
                            <span className="kp-team-live">
                              <ThinkingOrb state="working" size={20} theme={mode} aria-hidden="true" />
                              <span>Working now</span>
                            </span>
                          ) : null}
                          <span className="kp-team-agent-id cc-mono" title={member.agent_id}>
                            {member.agent_id || 'no agent id'}
                          </span>
                        </CardFooter>
                      </Card>
                    );
                    return (
                      <li className="kp-team-item" key={`${member.role}:${member.agent_id}:${member.vertical}`}>
                        {live ? (
                          <BorderBeam
                            className="kp-team-beam"
                            size="pulse-inner"
                            colorVariant="ocean"
                            theme={mode}
                            borderRadius={12}
                          >
                            {card}
                          </BorderBeam>
                        ) : (
                          card
                        )}
                      </li>
                    );
                  })}
                </ul>

                <p className="kp-team-note">
                  A run pins this version. Changing the roster writes a new version, and the orders already dispatched
                  keep the one they started with.
                </p>
              </>
            )}
          </AffectUiScope>
        </div>
      </section>
    </div>
  );
}
