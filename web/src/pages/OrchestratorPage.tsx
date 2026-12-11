import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type { EvidenceRecord, Run, Task, TaskReview, ValidateOrdersResponse } from '../api/types';
import { navigate, projectPath, runPath } from '../router';
import { ChevronLeftIcon, SparkIcon } from '../components/Icons';
import {
  EmptyState,
  ErrorNotice,
  LoadingLine,
  PageHeader,
  Panel,
  StatusPill,
  formatRelative,
} from '../components/ui';

const TEMPLATE = `---
model: opencode/nemotron-3-nano
kind: file
files:
  - src/greet.rs
read: src/lib.rs
---
GOAL: \`greet\` returns the name it is given.
1. Create \`src/greet.rs\` with \`pub fn greet(name: &str) -> String\`.
CHECK:
- \`greet\` is exported from \`src/greet.rs\`.
VERIFY: cargo test -p greet`;

/** One order per block, blocks separated by a line with three equals signs. */
function splitOrders(text: string): string[] {
  return text
    .split(/^\s*===\s*$/m)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

const ACTIVE = new Set(['pending', 'queued', 'running', 'waiting_approval']);

export function OrchestratorPage({ runId }: { runId: string }) {
  const [run, setRun] = useState<Run | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState(TEMPLATE);
  const [verdicts, setVerdicts] = useState<ValidateOrdersResponse | null>(null);
  const [busy, setBusy] = useState<'validate' | 'dispatch' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Record<string, TaskReview[]>>({});
  const [evidence, setEvidence] = useState<Record<string, EvidenceRecord[]>>({});
  const [open, setOpen] = useState<string | null>(null);
  const mounted = useRef(true);

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const current = await api.getRun(runId);
        const tree = await api.projectTree(current.project_id);
        const node = tree.runs.find((item) => item.run.id === current.id);
        if (!mounted.current) return;
        setRun(current);
        setTasks(node?.agents.flatMap((group) => group.tasks) ?? []);
        setError(null);
      } catch (cause) {
        if (!mounted.current) return;
        setError(cause instanceof Error ? cause.message : 'Could not load the run');
      } finally {
        if (mounted.current) setLoading(false);
      }
    },
    [runId],
  );

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  useEffect(() => {
    const anyActive = tasks.some((task) => ACTIVE.has(task.status.toLowerCase()));
    if (!anyActive) return;
    const timer = window.setInterval(() => void load(true), 5000);
    return () => window.clearInterval(timer);
  }, [tasks, load]);

  async function onValidate() {
    const blocks = splitOrders(orders);
    if (blocks.length === 0) return;
    setBusy('validate');
    setError(null);
    setNote(null);
    try {
      setVerdicts(await api.validateOrders(runId, blocks));
    } catch (cause) {
      setVerdicts(null);
      setError(cause instanceof Error ? cause.message : 'Could not validate the orders');
    } finally {
      setBusy(null);
    }
  }

  async function onDispatch() {
    const blocks = splitOrders(orders);
    if (blocks.length === 0) return;
    setBusy('dispatch');
    setError(null);
    setNote(null);
    try {
      const checked = await api.validateOrders(runId, blocks);
      setVerdicts(checked);
      if (!checked.valid) {
        setError('Fix the orders that failed validation before dispatching.');
        return;
      }
      const started = await api.dispatchOrders(runId, blocks);
      setNote(
        `${started.tasks.length} worker${started.tasks.length === 1 ? '' : 's'} started. ` +
          'Each one runs in its own worktree and is reviewed before it can be marked done.',
      );
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not dispatch the orders');
    } finally {
      setBusy(null);
    }
  }

  async function toggle(task: Task) {
    if (open === task.id) {
      setOpen(null);
      return;
    }
    setOpen(task.id);
    try {
      const [taskReviews, taskEvidence] = await Promise.all([
        api.listReviews(task.id),
        api.listEvidence(task.id),
      ]);
      setReviews((current) => ({ ...current, [task.id]: taskReviews }));
      setEvidence((current) => ({ ...current, [task.id]: taskEvidence }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the review');
    }
  }

  if (loading) {
    return (
      <div className="k-page">
        <LoadingLine label="Loading the orchestrator" />
      </div>
    );
  }

  if (!run) {
    return (
      <div className="k-page">
        <ErrorNotice
          message={error ?? 'This run does not exist in your organization.'}
          onRetry={() => void load()}
        />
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
        eyebrow="Orchestrator"
        title={run.goal}
        description={`Round ${run.current_round} · updated ${formatRelative(run.updated_at)}`}
        actions={
          <div className="k-run-head-actions">
            <StatusPill status={run.status} />
            <button type="button" className="k-button k-button--ghost" onClick={() => navigate(runPath(run.id))}>
              Task board
            </button>
          </div>
        }
      />

      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      {note && <p className="k-note">{note}</p>}

      <Panel className="k-console">
        <h2 className="k-console__title">Orders</h2>
        <p className="k-console__hint">
          One block per order, blocks separated by a line with <code>===</code>. Every order names
          the runtime/model, the files it may touch, the goal and the checks. A worker never sees a
          choice. Each order is reviewed read-only before it can be done.
        </p>
        <textarea
          className="k-textarea k-order-editor"
          rows={14}
          spellCheck={false}
          value={orders}
          onChange={(event) => {
            setOrders(event.target.value);
            setVerdicts(null);
            setNote(null);
          }}
          aria-label="Orders"
        />
        <div className="k-inline-form__actions">
          <button
            type="button"
            className="k-button k-button--ghost"
            disabled={busy !== null}
            onClick={() => void onValidate()}
          >
            {busy === 'validate' ? 'Validating…' : 'Validate'}
          </button>
          <button
            type="button"
            className="k-button k-button--primary"
            disabled={busy !== null}
            onClick={() => void onDispatch()}
          >
            <SparkIcon size={16} />
            {busy === 'dispatch' ? 'Dispatching…' : 'Dispatch'}
          </button>
        </div>

        {verdicts && (
          <ul className="k-verdicts">
            {verdicts.orders.map((verdict) => (
              <li key={verdict.index} className={verdict.valid ? 'k-verdict k-verdict--ok' : 'k-verdict k-verdict--fail'}>
                <span className="k-verdict__badge">{verdict.valid ? 'OK' : 'FAIL'}</span>
                <span className="k-verdict__goal">
                  Order {verdict.index + 1}: {verdict.goal || '(no goal)'}
                </span>
                <span className="k-verdict__meta">
                  {verdict.files.length} files · {verdict.steps} steps · {verdict.check} checks
                </span>
                {verdict.violations.length > 0 && (
                  <ul className="k-verdict__rules">
                    {verdict.violations.map((violation) => (
                      <li key={`${violation.rule}-${violation.message}`}>
                        <code>{violation.rule}</code> {violation.message}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <section className="k-console__workers" aria-labelledby="workers">
        <h2 id="workers" className="k-console__title">
          Workers
        </h2>
        {tasks.length === 0 ? (
          <EmptyState
            title="No worker yet"
            description="Dispatch one order: it becomes one task, one worktree and one branch under work/."
            action={
              <button type="button" className="k-button k-button--primary" onClick={() => void onDispatch()}>
                Dispatch the first order
              </button>
            }
          />
        ) : (
          <div className="k-workers">
            {tasks.map((task) => {
              const taskReviews = reviews[task.id] ?? [];
              const latest = taskReviews[0];
              const taskEvidence = evidence[task.id] ?? [];
              const lastEvidence = taskEvidence[0];
              return (
                <article key={task.id} className="k-worker">
                  <div className="k-worker__head">
                    <div>
                      <span className="k-agent">{task.agent}</span>
                      <h3 className="k-worker__title">{task.title}</h3>
                    </div>
                    <StatusPill status={task.status} />
                  </div>
                  {task.result_summary && <p className="k-worker__summary">{task.result_summary}</p>}
                  <div className="k-worker__actions">
                    <button type="button" className="k-button k-button--ghost" onClick={() => void toggle(task)}>
                      {open === task.id ? 'Hide review' : 'Review and evidence'}
                    </button>
                    {latest && (
                      <span className={latest.verdict === 'ok' ? 'k-verdict__badge' : 'k-verdict__badge k-verdict__badge--fail'}>
                        {latest.verdict === 'ok' ? 'review OK' : 'review FAIL'}
                      </span>
                    )}
                  </div>

                  {open === task.id && (
                    <div className="k-worker__review">
                      <h4 className="k-worker__label">Reviews</h4>
                      {taskReviews.length === 0 ? (
                        <p className="k-worker__empty">No review yet. The reviewer runs after the worker.</p>
                      ) : (
                        taskReviews.map((review) => (
                          <div key={review.id} className="k-review">
                            <span className={review.verdict === 'ok' ? 'k-verdict__badge' : 'k-verdict__badge k-verdict__badge--fail'}>
                              {review.verdict}
                            </span>
                            <span className="k-review__meta">
                              {review.reviewer} · {formatRelative(review.created_at)}
                            </span>
                            {review.notes && <pre className="k-review__notes">{review.notes}</pre>}
                          </div>
                        ))
                      )}

                      <h4 className="k-worker__label">Evidence</h4>
                      {!lastEvidence ? (
                        <p className="k-worker__empty">No evidence yet.</p>
                      ) : (
                        <div className="k-review">
                          <span className={lastEvidence.passed ? 'k-verdict__badge' : 'k-verdict__badge k-verdict__badge--fail'}>
                            {lastEvidence.passed ? 'evidence OK' : 'evidence FAIL'}
                          </span>
                          <span className="k-review__meta">commit {lastEvidence.commit_sha.slice(0, 12)}</span>
                          <pre className="k-review__notes">
                            {lastEvidence.commands.join('\n') || '(no command)'}
                            {'\n'}
                            exit codes: {lastEvidence.exit_codes.join(', ') || 'none'}
                          </pre>
                          <pre className="k-review__notes k-review__notes--tail">{lastEvidence.test_report}</pre>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
