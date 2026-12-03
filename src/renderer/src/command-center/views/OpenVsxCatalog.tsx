import { useState } from 'react';
import { api } from '../apiClient';
import type { OpenVsxExtension } from '../../../../shared/workspaceTools';

export function OpenVsxCatalog() {
  const bridge = window.yoji?.workspaceEditor;
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<OpenVsxExtension[]>();
  const [installed, setInstalled] = useState<string[]>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await task(); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }

  async function list() {
    if (!bridge) return;
    setInstalled((await bridge.compatibleEditor({ action: 'list' })).split('\n')
      .map((item) => item.trim()).filter((item) => /^[\w.-]+@[\w.-]+$/.test(item)));
  }

  return <section aria-labelledby="vdo-openvsx">
    <h2 id="vdo-openvsx">Open VSX extensions</h2>
    <p>Extensions run in a separate VSCodium window with a Kepler-specific profile.</p>
    <form onSubmit={(event) => {
      event.preventDefault();
      void run(async () => setEntries((await api.searchOpenVsx(query)).entries));
    }}>
      <label htmlFor="vdo-openvsx-query">Find an extension</label>
      <div className="vdo-workspace-actions">
        <input id="vdo-openvsx-query" className="cc-input" minLength={2} maxLength={100} required value={query}
          onChange={(event) => setQuery(event.target.value)} />
        <button className="cc-btn cc-btn-primary" disabled={busy || query.trim().length < 2}>Search Open VSX</button>
      </div>
    </form>
    <div className="vdo-workspace-actions">
      <button type="button" className="cc-btn" disabled={busy || !bridge} onClick={() => void run(list)}>List installed extensions</button>
      <button type="button" className="cc-btn" disabled={busy || !bridge} onClick={() => void run(async () => {
        if (!bridge || !await bridge.currentFolder()) throw new Error('Open a project folder in Kepler first.');
        await bridge.compatibleEditor({ action: 'open' });
      })}>Open project in VSCodium</button>
    </div>
    <p role="status">{message || (busy ? 'Working…' : entries?.length === 0 ? 'No extension matched.' : '')}</p>
    {installed && <ul aria-label="Installed extensions">
      {installed.map((entry) => <li key={entry}>{entry} <button type="button" className="cc-btn cc-btn-sm"
        disabled={busy || !bridge} onClick={() => void run(async () => {
          await bridge?.compatibleEditor({ action: 'remove', id: entry.split('@')[0] });
          await list();
        })}>Remove</button></li>)}
    </ul>}
    {entries && <ul className="vdo-workspace-items">
      {entries.map(({ namespace, name, version, title, description }) => {
        const id = `${namespace}.${name}`;
        return <li key={id}>
          <div><a href={`https://open-vsx.org/extension/${namespace}/${name}`} target="_blank" rel="noreferrer">{title}</a>
            <div>{id} · {version}</div><p>{description}</p></div>
          <button type="button" className="cc-btn" disabled={busy || !bridge} onClick={() => {
            if (!window.confirm(`Install ${id} ${version} into the Kepler VSCodium profile? Extensions run with your local permissions.`)) return;
            void run(async () => {
              await bridge?.compatibleEditor({ action: 'install', id, version });
              await list();
            });
          }}>Install in VSCodium</button>
        </li>;
      })}
    </ul>}
  </section>;
}
