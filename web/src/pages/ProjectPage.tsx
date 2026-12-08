import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Project, Run } from '../api/types';
import { navigate, runPath } from '../router';
import { ArrowRightIcon, ChevronLeftIcon, PlusIcon } from '../components/Icons';
import {
  EmptyState,
  ErrorNotice,
  LoadingLine,
  PageHeader,
  Panel,
  StatusPill,
  formatRelative,
} from '../components/ui';

export function ProjectPage({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [goal, setGoal] = useState('');
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [projectList, runList] = await Promise.all([api.listProjects(), api.listRuns(projectId)]);
      setProject(projectList.items.find((item) => item.id === projectId) ?? null);
      setRuns(runList);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the project');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [projectId]);

  async function onCreateRun(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = goal.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setError(null);
    try {
      const run = await api.createRun(projectId, trimmed);
      setRuns((current) => [run, ...current]);
      setGoal('');
      setCreating(false);
      navigate(runPath(run.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the run');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="k-page">
        <LoadingLine label="Loading project" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="k-page">
        <ErrorNotice message={error ?? 'This project does not exist in your organization.'} onRetry={() => void load()} />
        <button type="button" className="k-button k-button--ghost" onClick={() => navigate('/projects')}>
          <ChevronLeftIcon size={16} />
          Back to projects
        </button>
      </div>
    );
  }

  return (
    <div className="k-page">
      <button type="button" className="k-back" onClick={() => navigate('/projects')}>
        <ChevronLeftIcon size={15} />
        Projects
      </button>

      <PageHeader
        eyebrow="Project"
        title={project.name}
        description={`Created ${new Date(project.created_at).toLocaleDateString()}. Each run is a goal with its own task graph and evidence.`}
        actions={
          <button
            type="button"
            className="k-button k-button--primary"
            onClick={() => setCreating((value) => !value)}
          >
            <PlusIcon size={16} />
            New run
          </button>
        }
      />

      {error && <ErrorNotice message={error} onRetry={() => void load()} />}

      {creating && (
        <Panel className="k-create-panel">
          <form className="k-form k-form--run" onSubmit={onCreateRun}>
            <label className="k-field">
              <span className="k-field__label">Goal</span>
              <textarea
                className="k-textarea"
                autoFocus
                required
                rows={3}
                value={goal}
                onChange={(event) => setGoal(event.target.value)}
                placeholder="Add input validation to the public API and prove it with tests."
              />
              <span className="k-field__hint">
                Write the outcome, not the steps. Tasks and agents are assigned inside the run.
              </span>
            </label>
            <div className="k-inline-form__actions">
              <button type="button" className="k-button k-button--ghost" onClick={() => setCreating(false)}>
                Cancel
              </button>
              <button type="submit" className="k-button k-button--primary" disabled={submitting}>
                {submitting ? 'Starting…' : 'Start run'}
              </button>
            </div>
          </form>
        </Panel>
      )}

      <div className="k-section-head">
        <h2 className="k-section-title">Runs</h2>
        <span className="k-count">{runs.length}</span>
      </div>

      {runs.length === 0 ? (
        <EmptyState
          title="No runs yet"
          description="Start a run with the outcome you want. Kepler keeps the task graph and the evidence together."
          action={
            <button type="button" className="k-button k-button--primary" onClick={() => setCreating(true)}>
              <PlusIcon size={16} />
              Start the first run
            </button>
          }
        />
      ) : (
        <div className="k-list">
          {runs.map((run) => (
            <button
              key={run.id}
              type="button"
              className="k-run-row"
              onClick={() => navigate(runPath(run.id))}
            >
              <span className="k-run-row__status">
                <StatusPill status={run.status} />
              </span>
              <span className="k-run-row__goal">{run.goal}</span>
              <span className="k-run-row__meta">
                Round {run.current_round} · {formatRelative(run.updated_at)}
              </span>
              <span className="k-run-row__arrow" aria-hidden>
                <ArrowRightIcon size={16} />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
