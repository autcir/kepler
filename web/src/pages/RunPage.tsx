import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Run, Task, TaskBoardColumn } from '../api/types';
import { navigate, orchestratorPath, projectPath } from '../router';
import { ChevronLeftIcon, PlusIcon, SparkIcon } from '../components/Icons';
import {
  EmptyState,
  ErrorNotice,
  LoadingLine,
  PageHeader,
  Panel,
  StatusPill,
  formatRelative,
} from '../components/ui';

const AGENTS = ['backend', 'frontend', 'qa', 'reviewer', 'docs'];

function columnFor(status: string): TaskBoardColumn {
  const normalized = status.toLowerCase();
  if (normalized === 'done') return 'done';
  if (normalized === 'running') return 'running';
  if (normalized === 'failed' || normalized === 'escalation_required') return 'blocked';
  return 'pending';
}

const COLUMNS: { id: TaskBoardColumn; label: string; hint: string }[] = [
  { id: 'pending', label: 'Pending', hint: 'Ready to be claimed' },
  { id: 'running', label: 'Running', hint: 'Agents at work' },
  { id: 'blocked', label: 'Blocked', hint: 'Needs a decision' },
  { id: 'done', label: 'Done', hint: 'Verified work' },
];

export function RunPage({ runId }: { runId: string }) {
  const [run, setRun] = useState<Run | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [agent, setAgent] = useState(AGENTS[0]);
  const [title, setTitle] = useState('');
  const [criteria, setCriteria] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const current = await api.getRun(runId);
      const tree = await api.projectTree(current.project_id);
      const node = tree.runs.find((item) => item.run.id === current.id);
      setRun(current);
      setTasks(node?.agents.flatMap((group) => group.tasks) ?? []);
      setEvents(node?.event_count ?? 0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the run');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [runId]);

  async function onCreateTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!run) return;

    const trimmedTitle = title.trim();
    const trimmedCriteria = criteria.trim();
    if (!trimmedTitle || !trimmedCriteria) return;

    setSubmitting(true);
    setError(null);
    try {
      const task = await api.createTask(run.id, {
        agent,
        title: trimmedTitle,
        acceptance_criteria: trimmedCriteria,
      });
      setTasks((current) => [...current, task]);
      setTitle('');
      setCriteria('');
      setAdding(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the task');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="k-page">
        <LoadingLine label="Loading run" />
      </div>
    );
  }

  if (!run) {
    return (
      <div className="k-page">
        <ErrorNotice message={error ?? 'This run does not exist in your organization.'} onRetry={() => void load()} />
        <button type="button" className="k-button k-button--ghost" onClick={() => navigate('/projects')}>
          <ChevronLeftIcon size={16} />
          Back to projects
        </button>
      </div>
    );
  }

  return (
    <div className="k-page">
      <button type="button" className="k-back" onClick={() => navigate(projectPath(run.project_id))}>
        <ChevronLeftIcon size={15} />
        Project
      </button>

      <PageHeader
        eyebrow="Run"
        title={run.goal}
        description={`Round ${run.current_round} · ${events} events · updated ${formatRelative(run.updated_at)}`}
        actions={
          <div className="k-run-head-actions">
            <StatusPill status={run.status} />
            <button
              type="button"
              className="k-button k-button--ghost"
              onClick={() => navigate(orchestratorPath(run.id))}
            >
              Orchestrator
            </button>
            <button type="button" className="k-button k-button--primary" onClick={() => setAdding((value) => !value)}>
              <PlusIcon size={16} />
              Add task
            </button>
          </div>
        }
      />

      {error && <ErrorNotice message={error} onRetry={() => void load()} />}

      {adding && (
        <Panel className="k-create-panel">
          <form className="k-form k-form--task" onSubmit={onCreateTask}>
            <div className="k-form__row">
              <label className="k-field">
                <span className="k-field__label">Agent</span>
                <input
                  className="k-input"
                  list="kepler-agents"
                  required
                  value={agent}
                  onChange={(event) => setAgent(event.target.value)}
                />
                <datalist id="kepler-agents">
                  {AGENTS.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </label>
              <label className="k-field k-field--grow">
                <span className="k-field__label">Task title</span>
                <input
                  className="k-input"
                  autoFocus
                  required
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Validate the create-project payload"
                />
              </label>
            </div>
            <label className="k-field">
              <span className="k-field__label">Acceptance criteria</span>
              <textarea
                className="k-textarea"
                required
                rows={2}
                value={criteria}
                onChange={(event) => setCriteria(event.target.value)}
                placeholder="Invalid names return 422; the happy path returns 201 and a project row."
              />
            </label>
            <div className="k-inline-form__actions">
              <button type="button" className="k-button k-button--ghost" onClick={() => setAdding(false)}>
                Cancel
              </button>
              <button type="submit" className="k-button k-button--primary" disabled={submitting}>
                {submitting ? 'Adding…' : 'Add task'}
              </button>
            </div>
          </form>
        </Panel>
      )}

      {tasks.length === 0 ? (
        <EmptyState
          title="The board is empty"
          description="Add the first task. Tasks without dependencies become ready for an agent to claim."
          action={
            <button type="button" className="k-button k-button--primary" onClick={() => setAdding(true)}>
              <SparkIcon size={16} />
              Add the first task
            </button>
          }
        />
      ) : (
        <div className="k-board">
          {COLUMNS.map((column) => {
            const items = tasks.filter((task) => columnFor(task.status) === column.id);
            return (
              <section key={column.id} className="k-column" aria-labelledby={`column-${column.id}`}>
                <header className="k-column__head">
                  <h2 id={`column-${column.id}`} className="k-column__title">
                    {column.label}
                  </h2>
                  <span className="k-count">{items.length}</span>
                </header>
                <p className="k-column__hint">{column.hint}</p>
                <div className="k-column__body">
                  {items.map((task) => (
                    <article key={task.id} className="k-task">
                      <div className="k-task__top">
                        <span className="k-agent">{task.agent}</span>
                        <StatusPill status={task.status} />
                      </div>
                      <h3 className="k-task__title">{task.title}</h3>
                      <p className="k-task__criteria">{task.acceptance_criteria}</p>
                      {task.depends_on.length > 0 && (
                        <p className="k-task__deps">{task.depends_on.length} dependencies</p>
                      )}
                    </article>
                  ))}
                  {items.length === 0 && <p className="k-column__empty">Nothing here.</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
