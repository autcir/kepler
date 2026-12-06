import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { RefreshCw } from 'lucide-react';
import type { BenchBoard } from '../../../../shared/benchBoard';
import { api } from '../apiClient';
import { EmptyStateCard, ErrorStateCard } from '../components/UiStates';

/** KS-3: the route table and the result per model, read from the bench files. */
export function BenchView(): ReactElement {
  const [board, setBoard] = useState<BenchBoard | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setBoard(await api.getBenchBoard());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the bench files.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="kp-view-page">
      <header className="kp-view-header">
        <div>
          <h1 className="kp-view-title">Banco dei modelli</h1>
          <p className="kp-view-subtitle">
            Quale modello lavora su quale tipo di passo, e come sono andati i modelli sui compiti veri. I dati vengono dai file del banco.
          </p>
        </div>
        <div className="kp-view-actions">
          <button type="button" className="cc-btn cc-btn-sm" disabled={loading} onClick={() => void load()}>
            <RefreshCw size={13} aria-hidden="true" /> Aggiorna
          </button>
        </div>
      </header>

      {error && <ErrorStateCard message={error} onRetry={() => void load()} retryLabel="Riprova" />}
      {board && !board.tableFound && (
        <EmptyStateCard
          title="Nessuna tabella delle rotte"
          description="Il file delle rotte manca o non è valido. Finché non c'è, Kepler sceglie agente e modello come prima."
        />
      )}

      {board?.tableFound && (
        <>
          <p className="cc-row-meta">
            Tabella del {board.tableCreatedAt ?? 'data sconosciuta'}
            {board.lastRun
              ? ` · ultimo giro ${board.lastRun.finishedAt} (esito ${board.lastRun.exitCode ?? 'sconosciuto'}, ${Math.round(board.lastRun.durationMs / 1000)} s)`
              : ' · nessun giro registrato'}
            {board.nextRunAt ? ` · prossimo giro ${board.nextRunAt}` : ''}
          </p>

          <section className="cc-card">
            <h2>Risultati per modello</h2>
            <table className="cc-table">
              <thead>
                <tr><th>Agente</th><th>Modello</th><th>Rotte</th><th>Punti medi</th><th>Secondi medi</th><th>Stato</th></tr>
              </thead>
              <tbody>
                {board.models.map((m) => (
                  <tr key={`${m.agent}/${m.model}`}>
                    <td>{m.agent}</td><td className="cc-mono">{m.model}</td><td>{m.routes}</td>
                    <td>{m.averagePoints ?? '–'}</td><td>{m.averageSeconds ?? '–'}</td><td>{m.state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="cc-card">
            <h2>Rotte</h2>
            <table className="cc-table">
              <thead>
                <tr><th>Tipo</th><th>Difficoltà</th><th>Durata</th><th>Modelli in ordine di scelta</th></tr>
              </thead>
              <tbody>
                {board.routes.map((r) => (
                  <tr key={r.key}>
                    <td>{r.kind}</td><td>{r.level}</td><td>{r.duration}</td>
                    <td>
                      {r.entries.map((e, i) => (
                        <span key={`${e.agent}/${e.model}/${i}`} className="cc-mono" style={{ marginRight: 10 }}>
                          {i + 1}. {e.agent} {e.model}{e.points !== undefined ? ` (${e.points} p)` : ''}{e.state === 'fermo' ? ' [fermo]' : ''}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {board && board.engines.length > 0 && (
        <section className="cc-card">
          <h2>Stato dei fornitori</h2>
          <ul>
            {board.engines.map((e) => (
              <li key={e.name}><span className="cc-mono">{e.name}</span>: {e.state}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
