import { WORKSPACE_AUTO_UPDATE_KEY } from '../../../../shared/workspaceTools';
import { OpenVsxCatalog } from './OpenVsxCatalog';
import { McpCatalog } from './McpCatalog';
import { useId, useState, type FormEvent } from 'react';
import { api } from '../apiClient';
import { EmptyStateCard, ErrorStateCard } from '../components/UiStates';
import type { DockerContainer, GitHubWorkspace, WorkspaceUpdateInfo } from '../../../../shared/workspaceTools';

function githubUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    return url.origin === 'https://github.com' && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function GitHubItems({ title, items }: { title: string; items: { label: string; state: string; url: string }[] }) {
  return (
    <section>
      <h3>{title}</h3>
      {items.length ? (
        <ul className="vdo-workspace-items">
          {items.map(({ label, state, url }) => (
            <li key={url}>
              <a href={githubUrl(url)} target="_blank" rel="noreferrer">{label}</a>
              <span>{state}</span>
            </li>
          ))}
        </ul>
      ) : <p className="cc-row-meta">No results.</p>}
    </section>
  );
}

export function WorkspaceToolsView({ desktop }: { desktop: boolean }) {
  const [autoUpdate, setAutoUpdate] = useState(() => {
    try { return window.localStorage.getItem(WORKSPACE_AUTO_UPDATE_KEY) === 'true'; }
    catch { return false; }
  });
  const [updates, setUpdates] = useState<WorkspaceUpdateInfo>();
  const [updateMessage, setUpdateMessage] = useState('');
  const [installingUpdate, setInstallingUpdate] = useState(false);
  async function installUpdate(version: string) {
    if (!window.confirm(`Verify and install Kepler ${version} into the per-user AppImage launcher?`)) return;
    setInstallingUpdate(true);
    try {
      const result = await window.yoji?.installWorkspaceUpdate?.(version);
      if (result) setUpdateMessage(`Kepler ${result.version} installed. Quit and reopen Kepler when ready.`);
    } catch (error) {
      setUpdateMessage(error instanceof Error ? error.message : 'Could not verify the update.');
    } finally { setInstallingUpdate(false); }
  }
  async function checkUpdates() {
    setUpdates(undefined);
    setUpdateMessage('Checking GitHub Releases…');
    try {
      const result = await api.checkWorkspaceUpdate();
      setUpdates(result);
      setUpdateMessage(result.update ? 'An update is available.' : `No newer release found for ${result.current}.`);
    } catch (error) {
      setUpdateMessage(error instanceof Error ? error.message : 'Update check failed.');
    }
  }

  const repositoryId = useId();
  const [repository, setRepository] = useState('');
  const [github, setGitHub] = useState<GitHubWorkspace>();
  const [githubBusy, setGitHubBusy] = useState(false);
  const [githubError, setGitHubError] = useState('');
  const [containers, setContainers] = useState<DockerContainer[]>();
  const [dockerBusy, setDockerBusy] = useState(false);
  const [dockerError, setDockerError] = useState('');
  const [logs, setLogs] = useState<{ name: string; text: string }>();

  async function loadGitHub(event: FormEvent) {
    event.preventDefault();
    setGitHub(undefined);
    setGitHubBusy(true);
    setGitHubError('');
    try {
      setGitHub(await api.getWorkspaceGitHub(repository.trim()));
    } catch (error) {
      setGitHubError(String(error instanceof Error ? error.message : error));
    } finally {
      setGitHubBusy(false);
    }
  }

  async function useDocker(task: () => Promise<void>) {
    setDockerBusy(true);
    setDockerError('');
    try {
      await task();
    } catch (error) {
      setDockerError(String(error instanceof Error ? error.message : error));
    } finally {
      setDockerBusy(false);
    }
  }

  async function refreshContainers() {
    setContainers((await api.getDockerContainers()).containers);
  }

  return (
    <div className="kp-view-page vdo-workspace-tools-view">
      <header className="kp-view-header">
        <div>
          <h1 className="kp-view-title">GitHub &amp; Docker</h1>
          <p className="kp-view-subtitle">Inspect local GitHub activity, MCP servers, OpenVSX extensions, updates, and Docker containers.</p>
        </div>
      </header>
      {!desktop ? (
        <EmptyStateCard
          title="Desktop runtime required"
          description="Open Kepler desktop to connect to your local GitHub CLI and Docker daemon."
        />
      ) : (
        <>
          <section aria-labelledby="vdo-github-heading">
            <h2 id="vdo-github-heading">GitHub</h2>
            <form onSubmit={(event) => void loadGitHub(event)}>
              <label htmlFor={repositoryId}>Repository</label>
              <div className="vdo-workspace-actions">
                <input id={repositoryId} value={repository} onChange={(event) => setRepository(event.target.value)}
                  className="cc-input" placeholder="owner/repository" required maxLength={140} />
                <button className="cc-btn cc-btn-primary kp-touch-btn" disabled={githubBusy}>Open</button>
              </div>
            </form>
            {githubBusy && <p role="status">Loading GitHub activity...</p>}
            {githubError && <ErrorStateCard message={githubError} onRetry={() => setGitHubError('')} retryLabel="Dismiss" />}
            {github && (
              <>
                <a href={githubUrl(github.repository.url)} target="_blank" rel="noreferrer">{github.repository.nameWithOwner}</a>
                {github.repository.description && <p>{github.repository.description}</p>}
                <GitHubItems title="Pull requests" items={github.pulls.map((item) => ({ ...item, label: `#${item.number} ${item.title}` }))} />
                {github.repository.hasIssuesEnabled
                  ? <GitHubItems title="Issues" items={github.issues.map((item) => ({ ...item, label: `#${item.number} ${item.title}` }))} />
                  : <p className="cc-row-meta">Issues are disabled for this repository.</p>}
                <GitHubItems title="Actions" items={github.runs.map((item) => ({ ...item, label: item.displayTitle, state: item.conclusion || item.status }))} />
              </>
            )}
          </section>
          <McpCatalog />
          <OpenVsxCatalog />
          <section aria-labelledby="vdo-updates-heading">
            <h2 id="vdo-updates-heading">Updates</h2>
            <button type="button" className="cc-btn" onClick={() => void checkUpdates()}>Check for updates</button>
            {updates?.autoInstallSupported && <label>
              <input type="checkbox" checked={autoUpdate} onChange={(event) => {
                try {
                  window.localStorage.setItem(WORKSPACE_AUTO_UPDATE_KEY, String(event.target.checked));
                  setAutoUpdate(event.target.checked);
                } catch { setUpdateMessage('Could not save your update preference.'); }
              }} /> Install verified updates automatically
            </label>}
            <p role="status">{updateMessage}</p>
            {updates?.update && <div className="vdo-workspace-actions">
              <a href={updates.update.url} target="_blank" rel="noreferrer">Download Kepler {updates.update.version}</a>
              {updates.autoInstallSupported && updates.update.verifiedInstallationAvailable && window.yoji?.installWorkspaceUpdate &&
                <button type="button" className="cc-btn cc-btn-primary" disabled={installingUpdate}
                  onClick={() => { if (updates.update) void installUpdate(updates.update.version); }}>
                  {installingUpdate ? 'Verifying update…' : 'Verify and install'}
                </button>}
            </div>}
          </section>
          <section aria-labelledby="vdo-docker-heading">
            <h2 id="vdo-docker-heading">Docker</h2>
            <button type="button" className="cc-btn" disabled={dockerBusy} onClick={() => void useDocker(refreshContainers)}>
              {containers ? 'Refresh containers' : 'Load containers'}
            </button>
            {dockerBusy && <p>Waiting for Docker…</p>}
            <div role="status">{dockerError || (containers?.length === 0 ? 'No containers.' : '')}</div>
            <ul className="vdo-workspace-items">
              {containers?.map((item) => (
                <li key={item.ID}>
                  <div><strong>{item.Names}</strong><div>{item.Image} · {item.Status}</div>{item.Ports && <div>{item.Ports}</div>}</div>
                  <div className="vdo-workspace-actions">
                    <button className="cc-btn" disabled={dockerBusy} onClick={() => void useDocker(async () => {
                      setLogs({ name: item.Names, text: (await api.getDockerLogs(item.ID)).logs });
                    })}>Logs</button>
                    {['running', 'exited', 'created'].includes(item.State) && (
                      <button className="cc-btn" disabled={dockerBusy} onClick={() => {
                        const action = item.State === 'running' ? 'stop' : 'start';
                        if (action === 'stop' && !window.confirm(`Stop ${item.Names}?`)) return;
                        void useDocker(async () => {
                          await api.setDockerContainerState(item.ID, action);
                          await refreshContainers();
                        });
                      }}>{item.State === 'running' ? 'Stop' : 'Start'}</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {logs && <section><h3>Logs for {logs.name}</h3><pre>{logs.text || 'No log entries.'}</pre></section>}
          </section>
        </>
      )}
    </div>
  );
}
