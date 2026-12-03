import { previewUrl } from '../../../../shared/workspaceBrowser';
import { WorkspaceTerminal } from './WorkspaceTerminal';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { Code, File, Folder } from 'lucide-react';
import { basicSetup, EditorView } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { json } from '@codemirror/lang-json';
import type { WorkspaceCommand, WorkspaceDefinition, WorkspaceEntry, WorkspaceGitState, WorkspaceJob, WorkspaceLanguageResult, WorkspaceMatch, WorkspaceText } from '../../../../shared/workspaceEditor';

function CodeSurface({ file, onEdit, jump, onDefinition }: {
  file: WorkspaceText; onEdit: (text: string) => void; jump?: { path: string; line: number };
  onDefinition: (location: WorkspaceDefinition) => void;
}) {
  const languageBridge = window.yoji?.workspaceEditor;
  const [languageResult, setLanguageResult] = useState<(WorkspaceLanguageResult & { source: string; from: number; to: number })>();
  const [definitions, setDefinitions] = useState<WorkspaceDefinition[]>();
  const [languageBusy, setLanguageBusy] = useState(false);
  const [languageError, setLanguageError] = useState('');
  const parent = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const initial = useRef(file);
  const change = useRef(onEdit);
  useEffect(() => { change.current = onEdit; }, [onEdit]);

  useEffect(() => {
    if (!parent.current) return;
    const { path, text } = initial.current;
    const ext = path.split('.').at(-1)?.toLowerCase();
    const language = ext === 'json' ? json() : ext === 'css' ? css() : ext === 'html' ? html() :
      ext && ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs'].includes(ext)
        ? javascript({ jsx: ['tsx', 'jsx'].includes(ext), typescript: ['ts', 'tsx'].includes(ext) })
        : [];
    const crlf = text.includes('\r\n') && !text.replaceAll('\r\n', '').includes('\n');
    const view = new EditorView({
      parent: parent.current, doc: text,
      extensions: [
        basicSetup, language,
        EditorView.contentAttributes.of({ 'aria-label': `Edit ${path}` }),
        EditorView.theme({
          '&': { background: 'var(--cc-surface)', color: 'var(--cc-text)', minHeight: '25rem' },
          '.cm-gutters': { background: 'var(--cc-bg)', color: 'var(--cc-text-3)', borderColor: 'var(--cc-border)' },
          '.cm-activeLine,.cm-activeLineGutter': { background: 'var(--cc-surface-hover)' },
          '.cm-content': { caretColor: 'var(--cc-text)', fontFamily: 'var(--cc-font-mono)' },
          '.cm-scroller': { maxHeight: '65vh', overflow: 'auto' },
          '&.cm-focused': { outline: '1px solid var(--cc-accent)' },
        }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          const value = update.state.doc.toString();
          change.current(crlf ? value.replaceAll('\n', '\r\n') : value);
        }),
      ],
    });
    editor.current = view;
    return () => { editor.current = null; view.destroy(); };
  }, []);
  useEffect(() => {
    const view = editor.current;
    if (!view || !jump || jump.path !== file.path) return;
    view.dispatch({ selection: { anchor: view.state.doc.line(Math.min(jump.line, view.state.doc.lines)).from }, scrollIntoView: true });
    view.focus();
  }, [file.path, jump]);
  async function getSuggestions() {
    const view = editor.current;
    if (!view || !languageBridge) return;
    const source = view.state.doc.toString();
    const to = view.state.selection.main.head;
    const currentLine = view.state.doc.lineAt(to);
    const prefix = source.slice(currentLine.from, to).match(/[\w$]+$/)?.[0] ?? '';
    setLanguageBusy(true);
    setLanguageError('');
    setLanguageResult(undefined);
    try {
      const result = await languageBridge.suggest(file.path, source, currentLine.number - 1, to - currentLine.from);
      setLanguageResult({ ...result, source, from: to - prefix.length, to });
    } catch (error) {
      setLanguageError(error instanceof Error ? error.message : 'The language server did not respond.');
    } finally {
      setLanguageBusy(false);
    }
  }

  async function findDefinition() {
    const view = editor.current;
    if (!view || !languageBridge) return;
    const cursor = view.state.selection.main.head;
    const line = view.state.doc.lineAt(cursor);
    setLanguageBusy(true);
    setLanguageError('');
    setDefinitions(undefined);
    try {
      const locations = await languageBridge.definition(file.path, view.state.doc.toString(), line.number - 1, cursor - line.from);
      if (locations.length === 1) onDefinition(locations[0]);
      else setDefinitions(locations);
    } catch (error) {
      setLanguageError(error instanceof Error ? error.message : 'The language server did not respond.');
    } finally { setLanguageBusy(false); }
  }

  return <>
    <div className="vdo-code-surface" ref={parent} />
    {languageBridge && /\.(?:[cm]?[jt]sx?|rs)$/i.test(file.path) && <div className="vdo-code-suggestions">
      <button type="button" className="cc-btn cc-btn-sm" title="Request code suggestions at the cursor"
        disabled={languageBusy} onClick={() => void getSuggestions()}>{languageBusy ? 'Getting suggestions…' : 'Code suggestions'}</button>
      <button type="button" className="cc-btn cc-btn-sm" disabled={languageBusy} onClick={() => void findDefinition()}>Go to definition</button>
      {definitions && (definitions.length ? <ul>
        {definitions.map((location) => <li key={JSON.stringify(location)}>
          <button type="button" className="cc-btn cc-btn-sm" onClick={() => onDefinition(location)}>{location.path}:{location.line}</button>
        </li>)}
      </ul> : <p>No definition found in this project.</p>)}
      {languageError && <p role="status">{languageError}</p>}
      {languageResult && <>
        {languageResult.suggestions.length > 0 ? <div className="vdo-workspace-actions" aria-label="Code suggestions">
          {languageResult.suggestions.slice(0, 24).map((suggestion) => <button key={suggestion} type="button" className="cc-btn cc-btn-sm"
            onClick={() => {
              const view = editor.current;
              if (!view) return;
              if (view.state.doc.toString() !== languageResult.source) {
                setLanguageError('The file changed. Request suggestions again.');
                setLanguageResult(undefined);
                return;
              }
              view.dispatch({ changes: { from: languageResult.from, to: languageResult.to, insert: suggestion },
                selection: { anchor: languageResult.from + suggestion.length } });
              view.focus();
              setLanguageResult(undefined);
            }}>{suggestion}</button>)}
        </div> : <p>No suggestions at the cursor.</p>}
        {languageResult.diagnostics.length > 0 && <ul aria-label="Language server diagnostics">
          {languageResult.diagnostics.map(({ line, message }, index) => <li key={index}>Line {line} · {message}</li>)}
        </ul>}
      </>}
    </div>}
  </>;
}

type Draft = WorkspaceText & { edited: string };

interface WorkspaceEditorProps {
  onDirty?: (dirty: boolean) => void;
  directoryHint?: string;
  explorerHost?: HTMLElement | null;
  taskHost?: HTMLElement | null;
  tasksOpen?: boolean;
  folderRequest?: number;
  onAskAboutFolder?: (root: string) => Promise<void>;
  onToggleTasks?: () => void;
  onOpenPreview?: (url: string, root: string) => void;
}

export function WorkspaceEditorView({ onDirty, directoryHint, explorerHost, taskHost, tasksOpen, onToggleTasks, folderRequest = 0, onAskAboutFolder, onOpenPreview }: WorkspaceEditorProps) {
  const bridge = window.yoji?.workspaceEditor;
  const [root, setRoot] = useState('');
  const [directory, setDirectory] = useState('');
  const [entries, setEntries] = useState<WorkspaceEntry[]>([]);
  const [filter, setFilter] = useState('');
  const [newName, setNewName] = useState('');
  const [query, setQuery] = useState('');
  const [shellOpen, setShellOpen] = useState(false);
  const [matches, setMatches] = useState<WorkspaceMatch[]>();
  const [jump, setJump] = useState<{ path: string; line: number }>();
  const [cloneSlug, setCloneSlug] = useState('');
  const [showClone, setShowClone] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [active, setActive] = useState('');
  const [generation, setGeneration] = useState(0);
  const [diff, setDiff] = useState<WorkspaceGitState>();
  const [prTitle, setPrTitle] = useState('');
  const [prBody, setPrBody] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [jobs, setJobs] = useState<WorkspaceJob[]>([]);
  const [selectedJob, setSelectedJob] = useState('');
  const currentJob = jobs.find((job) => job.id === selectedJob) ?? jobs.at(-1);
  const previewLinks = [...new Set(
    (currentJob?.status === 'running' ? currentJob.output.match(/https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):\d{1,5}(?:\/[^\s<>"'\x1b]*)?/g) ?? [] : [])
      .map((url) => previewUrl(url)?.href).filter((url): url is string => !!url),
  )].slice(0, 4);
  const draft = drafts.find((file) => file.path === active);
  const dirty = drafts.some((file) => file.text !== file.edited);

  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);

  useEffect(() => {
    if (!dirty) return;
    const confirmExit = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', confirmExit);
    return () => window.removeEventListener('beforeunload', confirmExit);
  }, [dirty]);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    void bridge.currentFolder().then(async (path) => {
      if (!path) return;
      const files = await bridge.list('');
      if (!active) return;
      setRoot(path);
      setEntries(files);
    }).catch((error: unknown) => { if (active) setMessage(String(error)); });
    return () => { active = false; };
  }, [bridge]);

  useEffect(() => {
    if (!bridge || !root) return;
    let active = true;
    const poll = () => {
      void bridge.jobs().then((items) => { if (active) setJobs(items); }).catch(() => undefined);
    };
    poll();
    const timer = window.setInterval(poll, 1200);
    return () => { active = false; clearInterval(timer); };
  }, [bridge, root]);

  async function startCommand(command: WorkspaceCommand) {
    if (!bridge) return;
    await bridge.run(command);
    setJobs(await bridge.jobs());
    setSelectedJob('');
  }

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await task();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function showFolder(path: string) {
    if (!bridge) return;
    setEntries(await bridge.list(path));
    setDirectory(path);
    setFilter('');
  }

  async function switchFolder(open: () => Promise<string | null>) {
    if (dirty && !window.confirm('Discard unsaved editor changes?')) return;
    const path = await open();
    if (!path) return;
    setRoot(path);
    setDrafts([]);
    setActive('');
    setMatches(undefined);
    setQuery('');
    setNewName('');
    setShellOpen(false);
    setJump(undefined);
    setDiff(undefined);
    setJobs([]);
    setSelectedJob('');
    setShowClone(false);
    await showFolder('');
  }

  async function openFolder() {
    if (bridge) await switchFolder(() => bridge.openFolder(directoryHint));
  }

  const lastFolderRequest = useRef(0);
  useEffect(() => {
    if (folderRequest <= lastFolderRequest.current) return;
    lastFolderRequest.current = folderRequest;
    void run(openFolder);
  }, [folderRequest, openFolder, run]);

  async function openEntry(entry: WorkspaceEntry) {
    if (!bridge) return;
    if (entry.directory) {
      await showFolder(entry.path);
      return;
    }
    if (!drafts.some((file) => file.path === entry.path)) {
      const file = await bridge.read(entry.path);
      setDrafts((existing) => [...existing, { ...file, edited: file.text }]);
    }
    setActive(entry.path);
  }

  async function createFile() {
    if (!bridge || !newName.trim()) return;
    const file = await bridge.create(directory ? `${directory}/${newName.trim()}` : newName.trim());
    setDrafts((existing) => [...existing, { ...file, edited: file.text }]);
    setActive(file.path);
    setNewName('');
    await showFolder(directory);
  }

  async function save() {
    if (!bridge || !draft || draft.text === draft.edited) return;
    const saved = await bridge.save({ path: draft.path, revision: draft.revision, text: draft.edited });
    setDrafts((existing) => existing.map((file) => file.path === saved.path ? { ...file, ...saved } : file));
    setDiff(undefined);
    setMessage(`Saved ${saved.path}`);
  }

  async function reload() {
    if (!bridge || !draft || (draft.text !== draft.edited && !window.confirm('Reload and discard unsaved changes to this file?'))) return;
    const file = await bridge.read(draft.path);
    setDrafts((existing) => existing.map((item) => item.path === file.path ? { ...file, edited: file.text } : item));
    setGeneration((value) => value + 1);
  }

  const explorer = (
        <aside className="vdo-file-explorer" aria-label="File explorer">
          <strong title={root}>{root.split('/').at(-1)}</strong>
          <details>
            <summary>Search project</summary>
            <form onSubmit={(event) => {
              event.preventDefault();
              void run(async () => { if (bridge) setMatches(await bridge.search(query)); });
            }}>
              <input aria-label="Search project text" className="cc-input" value={query} required maxLength={240}
                onChange={(event) => setQuery(event.target.value)} />
              <button type="submit" className="cc-btn" disabled={busy}>Search</button>
            </form>
            {matches && (matches.length ? <ul>
              {matches.map((hit) => <li key={JSON.stringify([hit.path, hit.line])}>
                <button type="button" className="ag-ghost-btn" disabled={busy} title={hit.text} onClick={() => void run(async () => {
                  await openEntry({ path: hit.path, name: hit.path, directory: false });
                  setJump(hit);
                })}><span>{hit.path}:{hit.line}</span></button>
              </li>)}
            </ul> : <p>No matches</p>)}
          </details>
          <details>
            <summary>New file</summary>
            <form onSubmit={(event) => { event.preventDefault(); void run(createFile); }}>
              <input aria-label="New filename" className="cc-input" value={newName} required
                onChange={(event) => setNewName(event.target.value)} />
              <button type="submit" className="cc-btn" disabled={busy}>Create file</button>
            </form>
          </details>
          {directory && <button type="button" className="cc-btn" disabled={busy}
            onClick={() => void run(() => showFolder(directory.split('/').slice(0, -1).join('/')))}>Parent folder</button>}
          <label>
            Filter this folder
            <input className="cc-input" value={filter} onChange={(event) => setFilter(event.target.value)} />
          </label>
          <ul>
            {entries.filter((entry) => entry.name.toLowerCase().includes(filter.toLowerCase())).map((entry) => (
              <li key={entry.path}>
                <button type="button" className="ag-ghost-btn" disabled={busy} title={entry.path}
                  onClick={() => void run(() => openEntry(entry))}>
                  {entry.directory ? <Folder size={14} /> : <File size={14} />}
                  <span>{entry.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
  );

  const projectTasks = (
          <details className="vdo-editor-diff" open={taskHost ? true : undefined}>
            <summary>Project tasks and Docker Compose</summary>
            {bridge && <button type="button" className="cc-btn" aria-pressed={shellOpen}
              onClick={() => setShellOpen((open) => !open)}>{shellOpen ? 'Close local shell' : 'Open local shell'}</button>}
            {shellOpen && bridge && <WorkspaceTerminal bridge={bridge} />}
            <div className="vdo-workspace-actions" role="group" aria-label="Project commands">
              {([
                ['dev', 'Run dev'], ['test', 'Run tests'], ['build', 'Build'],
                ['compose-up', 'Compose up'], ['compose-stop', 'Compose stop'],
                ['compose-status', 'Compose status'], ['compose-logs', 'Compose logs'],
              ] as const).map(([command, label]) => (
                <button key={command} type="button" className="cc-btn" disabled={busy}
                  onClick={() => void run(() => startCommand(command))}>{label}</button>
              ))}
            </div>
            {jobs.length > 0 && <>
              <div className="vdo-workspace-actions" role="group" aria-label="Task output">
                {jobs.map((job) => <button key={job.id} type="button" className="cc-btn"
                  aria-pressed={currentJob?.id === job.id} onClick={() => setSelectedJob(job.id)}>
                  {job.command} · {job.status}
                </button>)}
              </div>
              {currentJob && <>
                <p>{currentJob.status}{currentJob.exitCode != null ? ` · exit ${currentJob.exitCode}` : ''}</p>
                {currentJob.status === 'running' && <button type="button" className="cc-btn" onClick={() => void run(async () => {
                  if (!bridge) return;
                  await bridge.stop(currentJob.id);
                  setJobs(await bridge.jobs());
                })}>Stop task</button>}
                {onOpenPreview && previewLinks.map((url) => <button key={url} type="button" className="cc-btn"
                  onClick={() => onOpenPreview(url, root)}>Preview {url}</button>)}
                <pre aria-label="Task output">{currentJob.output || 'No output yet.'}</pre>
              </>}
            </>}
          </details>
  );

  return (
    <div className="vdo-editor-workspace" onKeyDown={(event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void run(save);
      }
    }}>
      <header className="vdo-workspace-actions">
        {!explorerHost && <h1>Editor</h1>}
        <button type="button" className="cc-btn cc-btn-primary" disabled={!bridge || busy} onClick={() => void run(openFolder)}>{directoryHint && root !== directoryHint ? 'Open mission folder' : 'Open folder'}</button>
        {bridge && <button type="button" className="cc-btn" aria-expanded={showClone} disabled={busy}
          onClick={() => setShowClone((value) => !value)}>Clone GitHub repo</button>}
        {root && onAskAboutFolder && <button type="button" className="cc-btn" disabled={busy}
          onClick={() => void run(() => onAskAboutFolder(root))}>Ask an agent</button>}
        {root && onToggleTasks && <button type="button" className="cc-btn" aria-pressed={tasksOpen}
          onClick={onToggleTasks}>Tasks</button>}
        {root && <button type="button" className="cc-btn" disabled={busy} onClick={() => void run(async () => {
          if (bridge) setDiff(await bridge.diff());
        })}>Git diff</button>}
      </header>
      {showClone && bridge && <form className="vdo-workspace-actions" onSubmit={(event) => {
        event.preventDefault();
        void run(() => switchFolder(() => bridge.cloneGitHub(cloneSlug.trim())));
      }}>
        <label>Repository<input className="cc-input" value={cloneSlug} placeholder="owner/repository" required
          onChange={(event) => setCloneSlug(event.target.value)} /></label>
        <button type="submit" className="cc-btn" disabled={busy}>Choose destination and clone</button>
      </form>}
      {!bridge && <p>Open Kepler desktop to edit local files.</p>}
      <p role="status">{message}</p>
      {root && <div className={explorerHost ? "vdo-editor-layout vdo-editor-layout-docked" : "vdo-editor-layout"}>
        {explorerHost ? createPortal(explorer, explorerHost) : explorer}
        <section aria-label="Open files">
          {drafts.length > 0 && <div className="vdo-workspace-actions" role="group" aria-label="Open files">
            {drafts.map((file) => <button key={file.path} type="button" className="cc-btn" title={file.path}
              aria-pressed={file.path === active} disabled={busy} onClick={() => setActive(file.path)}>
              {file.path.split('/').at(-1)}{file.edited !== file.text ? ' *' : ''}
            </button>)}
          </div>}
          {draft && <>
            <div className="vdo-workspace-actions vdo-editor-file-toolbar">
              <code>{draft.path}</code>
              <button type="button" className="cc-btn" disabled={busy} onClick={() => void run(reload)}>Reload</button>
              <button type="button" className="cc-btn cc-btn-primary" disabled={busy || draft.text === draft.edited}
                onClick={() => void run(save)}>Save</button>
            </div>
            <CodeSurface onDefinition={(location) => void run(async () => {
              await openEntry({ path: location.path, name: location.path, directory: false });
              setJump(location);
            })} jump={jump} key={`${draft.path}:${generation}`} file={{ ...draft, text: draft.edited }} onEdit={(edited) =>
              setDrafts((existing) => existing.map((file) => file.path === draft.path ? { ...file, edited } : file))} />
          </>}
          {!draft && <p><Code size={16} /> Select a file to edit.</p>}
          {taskHost ? createPortal(projectTasks, taskHost) : projectTasks}
          {diff && bridge && <details open className="vdo-editor-diff">
            <summary>Source control · {diff.branch}</summary>
            {onOpenPreview && previewLinks.map((url) => <button key={url} type="button" className="cc-btn"
              onClick={() => onOpenPreview(url, root)}>Preview {url}</button>)}
            <div className="vdo-workspace-actions">
              {draft && <button type="button" className="cc-btn" disabled={busy || draft.text !== draft.edited}
                onClick={() => void run(async () => {
                  setMessage(await bridge.git({ action: 'stage', path: draft.path }));
                  setDiff(await bridge.diff());
                })}>Stage current file</button>}
              <button type="button" className="cc-btn" disabled={busy || diff.branch === 'HEAD'}
                onClick={() => {
                  if (!window.confirm(`Push committed changes on ${diff.branch} to origin?`)) return;
                  void run(async () => setMessage(await bridge.git({ action: 'push', branch: diff.branch })));
                }}>Push branch</button>
            </div>
            {diff.stagedTree && <form className="vdo-workspace-actions" onSubmit={(event) => {
              event.preventDefault();
              const stagedTree = diff.stagedTree;
              if (!stagedTree) return;
              void run(async () => {
                setMessage(await bridge.git({ action: 'commit', message: commitMessage, stagedTree }));
                setCommitMessage('');
                setDiff(await bridge.diff());
              });
            }}>
              <label>Commit staged changes<input className="cc-input" value={commitMessage} required maxLength={2000}
                onChange={(event) => setCommitMessage(event.target.value)} /></label>
              <button className="cc-btn cc-btn-primary" disabled={busy || !commitMessage.trim()}>Commit</button>
            </form>}
            {diff.branch !== 'HEAD' && <details>
              <summary>Open GitHub pull request</summary>
              <form className="vdo-workspace-actions" onSubmit={(event) => {
                event.preventDefault();
                if (!window.confirm(`Create a GitHub pull request from ${diff.branch}?`)) return;
                void run(async () => {
                  setMessage(await bridge.git({ action: 'pull-request', branch: diff.branch, title: prTitle, body: prBody }));
                  setPrTitle('');
                  setPrBody('');
                });
              }}>
                <label>Title<input className="cc-input" required maxLength={200} value={prTitle}
                  onChange={(event) => setPrTitle(event.target.value)} /></label>
                <label>Description<textarea className="cc-input" maxLength={20000} value={prBody}
                  onChange={(event) => setPrBody(event.target.value)} /></label>
                <button className="cc-btn cc-btn-primary" disabled={busy || !prTitle.trim()}>Create pull request</button>
              </form>
            </details>}
            {diff.stagedPatch && <pre aria-label="Staged diff">{diff.stagedPatch}</pre>}
            <pre aria-label="Working tree diff">{[diff.status, diff.patch].filter(Boolean).join('\n') || 'No changes.'}</pre>
          </details>}
        </section>
      </div>}
    </div>
  );
}
