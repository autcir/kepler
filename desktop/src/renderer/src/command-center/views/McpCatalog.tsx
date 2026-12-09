import { useEffect, useState, type FormEvent } from 'react';
import type { McpRegistryEntry } from '../../../../shared/workspaceTools';
import type { IntegrationPublic } from '../../../../shared/commandCenter';
import { api } from '../apiClient';

export function McpCatalog() {
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<McpRegistryEntry[]>();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const [connection, setConnection] = useState<IntegrationPublic>();
  const [endpoint, setEndpoint] = useState('');
  const [token, setToken] = useState('');
  const [connectionBusy, setConnectionBusy] = useState(false);
  const [connectionError, setConnectionError] = useState('');

  useEffect(() => {
    let active = true;
    void api.getIntegrations().then(({ integrations }) => {
      if (!active) return;
      const configured = integrations.find((item) => item.id === 'mcp');
      setConnection(configured);
      setEndpoint(configured?.endpointUrl ?? '');
    }).catch((error: unknown) => { if (active) setConnectionError(String(error)); });
    return () => { active = false; };
  }, []);

  async function manageConnection(action: 'test' | 'disconnect') {
    setConnectionBusy(true);
    setConnectionError('');
    try {
      if (action === 'disconnect') {
        setConnection((await api.disconnectIntegration('mcp')).integration);
        setEndpoint('');
      } else {
        const { integration } = await api.configureIntegration('mcp', { endpointUrl: endpoint, secret: token || undefined });
        setConnection(integration);
        const tested = await api.testIntegration('mcp');
        setConnection(tested.integration);
        if (!tested.ok) setConnectionError(tested.integration.lastError ?? 'Could not verify tools.');
      }
      setToken('');
    } catch (error) {
      setConnectionError(error instanceof Error ? error.message : 'Connection failed.');
    } finally { setConnectionBusy(false); }
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setEntries(undefined);
    setMessage('');
    try {
      setEntries((await api.searchMcpRegistry(query)).entries);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not reach the MCP Registry.');
    } finally {
      setLoading(false);
    }
  }

  return <section aria-labelledby="vdo-mcp-catalog">
    <h2 id="vdo-mcp-catalog">MCP Registry</h2>
    <details>
      <summary>Remote MCP connection</summary>
      <form onSubmit={(event) => { event.preventDefault(); void manageConnection('test'); }}>
        <label>HTTPS endpoint<input className="cc-input" type="url" required value={endpoint}
          disabled={connectionBusy} onChange={(event) => setEndpoint(event.target.value)} /></label>
        <label>Access token (optional)<input className="cc-input" type="password" autoComplete="new-password" value={token}
          disabled={connectionBusy} onChange={(event) => setToken(event.target.value)} /></label>
        <div className="vdo-workspace-actions">
          <button type="submit" className="cc-btn cc-btn-primary" disabled={connectionBusy}>{connectionBusy ? 'Working…' : 'Save and verify tools'}</button>
          {connection?.endpointUrl && <button type="button" className="cc-btn" disabled={connectionBusy}
            onClick={() => void manageConnection('disconnect')}>Disconnect</button>}
        </div>
      </form>
      <p role="status">{connectionError || (connection?.status === 'connected' ? 'Tool list verified.' : '')}</p>
      {connection?.status === 'connected' && <ul aria-label="Verified MCP tools">
        {connection.discoveredTools?.map((tool) => <li key={tool}>{tool}</li>)}
      </ul>}
    </details>
    <form onSubmit={(event) => void search(event)}>
      <label htmlFor="vdo-mcp-query">Find a server</label>
      <div className="vdo-workspace-actions">
        <input id="vdo-mcp-query" className="cc-input" minLength={3} maxLength={120} required value={query}
          onChange={(event) => setQuery(event.target.value)} />
        <button className="cc-btn cc-btn-primary" disabled={loading || Array.from(query.trim()).length < 3}>Search registry</button>
      </div>
    </form>
    <p role="status">{loading ? 'Searching official registry…' : message || (entries?.length === 0 ? 'No active servers matched.' : '')}</p>
    {entries && <ul className="vdo-workspace-items">
      {entries.map((entry) => <li key={entry.name}>
        <div><strong>{entry.name}</strong> <span>{entry.version}</span><p>{entry.description}</p></div>
        <div className="vdo-workspace-actions">
          {entry.source && <a href={entry.source} target="_blank" rel="noreferrer">Source</a>}
          {entry.remote && <button type="button" className="cc-btn" onClick={() => {
            if (!entry.remote) return;
            void navigator.clipboard.writeText(entry.remote).then(
              () => setMessage(`Endpoint copied for ${entry.name}.`),
              () => setMessage('Could not copy the endpoint.'),
            );
          }}>Copy MCP endpoint</button>}
        </div>
      </li>)}
    </ul>}
  </section>;
}
