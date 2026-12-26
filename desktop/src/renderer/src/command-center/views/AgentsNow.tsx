import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { ArrowLeft, ArrowUp } from 'lucide-react';
import type { Project } from '../../../../shared/commandCenter';
import type { AgentTerminal, TaskScreen, TerminalQuestion, Usage } from '../../../../shared/terminals';
import { ATTENTION_STATES, type AgentRow } from '../agentStatus';
import { nowItems, type NowItem } from '../agentsNow';
import { api } from '../apiClient';
import { AgentsUsage } from '../components/AgentsUsage';
import { AttentionBadge, AttentionGlyph } from '../components/AttentionBadge';
import type { OpenWork } from '../openWork';
import './agentsNow.css';

const LIST_EVERY = 4000;
const SCREEN_EVERY = 2500;
const USAGE_EVERY = 60_000;

/** Reads at once and then every so often, only while the page is in view. A slow answer is not asked twice. */
function useReading(read: () => Promise<void>, every: number): void {
  useEffect(() => {
    let busy = false;
    const tick = (): void => {
      if (busy || document.hidden) return;
      busy = true;
      void read().finally(() => {
        busy = false;
      });
    };
    tick();
    const timer = window.setInterval(tick, every);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [read, every]);
}

const FINISHED = new Set(['done', 'failed', 'stopped', 'cancelled']);

const reason = (error: unknown): string => (error instanceof Error ? error.message : 'The server did not answer');

function TerminalScreen({ terminal, writable }: { terminal: AgentTerminal; writable: boolean }): ReactElement {
  const [question, setQuestion] = useState<TerminalQuestion | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState('');
  const box = useRef<HTMLPreElement>(null);
  const atEnd = useRef(true);
  const id = terminal.id;
  const read = useCallback(async () => {
    try {
      const screen = await api.terminalScreen(id);
      setText(screen.text.trimEnd());
      setQuestion(screen.question ?? null);
      setError('');
    } catch (failure) {
      setError(reason(failure));
    }
  }, [id]);
  useReading(read, SCREEN_EVERY);
  // It follows the end, until the person scrolls up to read.
  useEffect(() => {
    if (box.current && atEnd.current) box.current.scrollTop = box.current.scrollHeight;
  }, [text]);
  return (
    <>
      {error && <p className="kp-now-error" role="alert">{error}</p>}
      <pre
        ref={box}
        tabIndex={0}
        aria-label={`Screen of ${terminal.name || id}`}
        onScroll={({ currentTarget: at }) => {
          atEnd.current = at.scrollHeight - at.scrollTop - at.clientHeight < 40;
        }}
      >
        {text ?? (error ? '' : 'Reading the screen…')}
      </pre>
      {writable && question && <AnswerTerminal key={question.mark} id={id} question={question} onAnswered={() => { setQuestion(null); void read(); }} />}
    </>
  );
}

const STEP_NAMES: Record<string, string> = { worker: 'What it wrote', verify: 'The check', review: 'The review' };

/** One agent of Kepler: what it writes now, then each attempt, check and review that ended. */
function WorkScreen({ taskId, onRead }: { taskId: string; onRead: (screen: TaskScreen) => void }): ReactElement {
  const [screen, setScreen] = useState<TaskScreen | null>(null);
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const read = useCallback(async () => {
    try {
      const next = await api.taskScreen(taskId);
      setScreen(next);
      onRead(next);
      setError('');
    } catch (failure) {
      setError(reason(failure));
    }
  }, [taskId, onRead]);
  useReading(read, SCREEN_EVERY);
  // It follows the end, until the person scrolls up to read.
  useEffect(() => {
    if (box.current && atEnd.current) box.current.scrollTop = box.current.scrollHeight;
  }, [screen]);
  const ended = screen && !screen.live && FINISHED.has(screen.status);
  return (
    <div
      ref={box}
      className="kp-now-work"
      tabIndex={0}
      role="region"
      aria-label="What this agent does"
      onScroll={({ currentTarget: at }) => {
        atEnd.current = at.scrollHeight - at.scrollTop - at.clientHeight < 40;
      }}
    >
      {error && <p className="kp-now-error" role="alert">{error}</p>}
      {!screen && !error && <p>Reading the screen…</p>}
      {screen?.steps.map((step) => (
        <section key={`${step.kind}-${step.at}`}>
          <h3>{STEP_NAMES[step.kind] ?? 'Output'}</h3>
          <pre>{step.text || 'It wrote nothing.'}</pre>
        </section>
      ))}
      {screen?.live && (
        <section>
          <h3>Now</h3>
          <pre>{screen.now || 'It has started and has not written yet.'}</pre>
        </section>
      )}
      {screen && !screen.live && !ended && <p>Nobody writes at this moment: it waits for its turn, its check or its review.</p>}
      {ended && screen.steps.length === 0 && <p>It ended and left no output.</p>}
    </div>
  );
}

/** The lines of its question. The server compares the question with the one shown here before it chooses. */
function AnswerTerminal({ id, question, onAnswered }: { id: string; question: TerminalQuestion; onAnswered: () => void }): ReactElement {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const answer = (option: number): void => {
    if (busy) return;
    setBusy(true);
    setError('');
    api.answerTerminal(id, question.mark, option)
      .then(onAnswered, (failure) => { setError(reason(failure)); setBusy(false); });
  };
  return (
    <div className="kp-now-answer" role="group" aria-label="Your answer">
      {error && <p className="kp-now-error" role="alert">{error}</p>}
      {question.options.map((option, index) => (
        <button key={index} type="button" className="cc-btn" disabled={busy} onClick={() => answer(index)}>{option}</button>
      ))}
    </div>
  );
}

/** A line to the agent. What it asks is answered with a line of its question, never with words from here. */
function WriteToTerminal({ terminal }: { terminal: AgentTerminal }): ReactElement {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const asks = terminal.status === 'blocked';
  const name = terminal.name || terminal.id;
  const send = (): void => {
    if (!text.trim() || busy || asks) return;
    setBusy(true);
    setError('');
    api.writeTerminal(terminal.id, text)
      .then(() => setText(''), (failure) => setError(reason(failure)))
      .finally(() => setBusy(false));
  };
  return (
    <form className="kp-now-write" onSubmit={(event) => { event.preventDefault(); send(); }}>
      {error && <p className="kp-now-error" role="alert">{error}</p>}
      <textarea
        rows={2}
        value={text}
        disabled={asks}
        aria-label={`Write to ${name}`}
        placeholder={asks ? 'It is asking something. Choose an answer above, or open its terminal.' : `Write to ${name}`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          send();
        }}
      />
      <button type="submit" className="ag-icon-btn" aria-label="Send" disabled={asks || busy || !text.trim()}>
        <ArrowUp size={16} aria-hidden="true" />
      </button>
    </form>
  );
}

/** Work for a new agent, in the project that is chosen. It starts where that project lives and goes on alone. */
function StartAgent({ projects, onStarted }: { projects: Project[]; onStarted: (id: string) => void }): ReactElement {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [task, setTask] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosen = projects.find((project) => project.id === projectId) ?? projects[0];
  const start = (): void => {
    if (!chosen || !task.trim() || busy) return;
    setBusy(true);
    setError('');
    api.startTerminal(chosen.id, task)
      .then(({ id }) => { setTask(''); onStarted(id); }, (failure) => setError(reason(failure)))
      .finally(() => setBusy(false));
  };
  return (
    <form className="kp-now-start" onSubmit={(event) => { event.preventDefault(); start(); }}>
      {error && <p className="kp-now-error" role="alert">{error}</p>}
      <select className="cc-select" aria-label="Project" value={chosen?.id ?? ''} onChange={(event) => setProjectId(event.target.value)}>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>{[project.name, project.homeMachine].filter(Boolean).join(' · ')}</option>
        ))}
      </select>
      <textarea rows={2} value={task} aria-label="What should the agent do?" placeholder="What should the agent do?" onChange={(event) => setTask(event.target.value)} />
      <button type="submit" className="cc-btn cc-btn-primary" disabled={busy || !task.trim()}>{busy ? 'Starting…' : 'Start an agent'}</button>
    </form>
  );
}

interface AgentsNowProps {
  rows: AgentRow[];
  projects: Project[];
  onOpenRow: (row: AgentRow) => void;
  /** The agent of Kepler that is open, also when it is no longer in the list. */
  work?: OpenWork | null;
  onOpenWork?: (work: OpenWork | null) => void;
}

/** Who is working, who waits for you and what is finished, in one place: Kepler's agents and the ones in terminals. */
export function AgentsNow({ rows, projects, onOpenRow, work = null, onOpenWork }: AgentsNowProps): ReactElement {
  const [terminals, setTerminals] = useState<AgentTerminal[]>([]);
  const [writable, setWritable] = useState(false);
  const [read, setRead] = useState(false);
  const [error, setError] = useState('');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const told = await api.terminals();
      setTerminals(told.terminals);
      setWritable(told.writable);
      setError('');
    } catch (failure) {
      setError(reason(failure));
    }
    setRead(true);
  }, []);
  useReading(load, LIST_EVERY);
  const [usage, setUsage] = useState<Usage | null>(null);
  // Beside the agents, never instead of them: when it does not answer, the page is as it was.
  const loadUsage = useCallback(() => api.usage().then(setUsage, () => setUsage(null)), []);
  useReading(loadUsage, USAGE_EVERY);

  const items = useMemo(() => nowItems(rows, terminals, projects), [rows, terminals, projects]);
  const homes = useMemo(() => projects.filter((project) => project.homeFolder && project.status !== 'archived'), [projects]);
  const open = items.find((item) => item.key === openKey && item.terminal);
  const [told, setTold] = useState<TaskScreen | null>(null);
  const seen = work && told?.task_id === work.taskId ? told : null;
  const pick = (item: NowItem): void => {
    onOpenWork?.(item.row?.taskId ? { taskId: item.row.taskId, title: item.title } : null);
    if (item.terminal) setOpenKey(item.key);
    else if (item.row && !item.row.taskId) onOpenRow(item.row);
  };
  const isOpen = (item: NowItem): boolean => (work ? item.row?.taskId === work.taskId : item.key === open?.key);

  return (
    <div className={`kp-now${open || work ? ' is-open' : ''}`}>
      <section className="kp-now-list" aria-label="Agents">
        <header>
          <h1>Agents</h1>
          <p>
            {ATTENTION_STATES.filter(({ state }) => state === 'needs_you' || state === 'working').map(({ state, label }) => (
              <span key={state}>
                <AttentionGlyph state={state} />
                {items.filter((item) => item.state === state).length} {label.toLowerCase()}
              </span>
            ))}
          </p>
        </header>
        {error && <p className="kp-now-error" role="alert">{error}</p>}
        {writable && homes.length > 0 && <StartAgent projects={homes} onStarted={(id) => { onOpenWork?.(null); setOpenKey(`terminal:${id}`); void load(); }} />}
        {ATTENTION_STATES.map(({ state, label }) => {
          const group = items.filter((item) => item.state === state);
          return group.length > 0 && (
            <section key={state} aria-label={label}>
              <h2>{label}<span className="cc-num">{group.length}</span></h2>
              <ul>
                {group.map((item) => (
                  <li key={item.key}>
                    <button type="button" aria-current={isOpen(item) || undefined} onClick={() => pick(item)}>
                      <AttentionGlyph state={state} label={label} />
                      <strong>{item.title}</strong>
                      <small>{item.where}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {read && !error && items.length === 0 && (
          <div className="kp-now-empty">
            <strong>Nobody is at work</strong>
            <p>An agent shows here as soon as you ask for something in a chat.</p>
          </div>
        )}
      </section>
      <section className="kp-now-screen" aria-label="Terminal">
        {work ? (
          <>
            <header>
              <button type="button" className="ag-icon-btn kp-now-back" onClick={() => onOpenWork?.(null)} aria-label="Back to the agents">
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              <div>
                <h2>{seen?.title ?? work.title}</h2>
                <small>{[seen?.agent === 'auto' ? '' : seen?.agent, projects.find((project) => project.id === seen?.project_id)?.name].filter(Boolean).join(' · ')}</small>
              </div>
              {seen && <AttentionBadge state={seen.live ? 'working' : seen.status === 'failed' ? 'needs_you' : FINISHED.has(seen.status) ? 'done' : 'waiting'} />}
            </header>
            <WorkScreen key={work.taskId} taskId={work.taskId} onRead={setTold} />
          </>
        ) : open?.terminal ? (
          <>
            <header>
              <button type="button" className="ag-icon-btn kp-now-back" onClick={() => setOpenKey(null)} aria-label="Back to the agents">
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              <div>
                <h2>{open.title}</h2>
                <small>{open.where}</small>
              </div>
              <AttentionBadge state={open.state} />
            </header>
            <TerminalScreen key={open.key} terminal={open.terminal} writable={writable} />
            {writable && <WriteToTerminal key={`write-${open.key}`} terminal={open.terminal} />}
          </>
        ) : usage && usage.plans.length + usage.skills.length > 0 ? (
          <AgentsUsage usage={usage} />
        ) : (
          <div className="kp-now-empty">
            <strong>Pick an agent</strong>
            <p>Its screen shows here as it moves, and stays when it has ended.</p>
          </div>
        )}
      </section>
    </div>
  );
}
