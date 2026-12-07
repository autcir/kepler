import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Crosshair, Globe2, RotateCw, Send, Square, X } from 'lucide-react';
import type { BrowserReviewEvidence, WorkspaceBrowserBridge, WorkspaceBrowserState } from '../../../../shared/workspaceBrowser';

interface Props {
  width: number;
  obscured: boolean;
  sessionLabel?: string;
  sessionId?: string;
  baseCommitSha?: string;
  initialUrl?: string;
  onEvidenceSaved: () => void;
  onClose: () => void;
  onUseAgent: (configPath: string) => void;
  onUseSelection: (context: { url: string; text: string }) => void;
}

const initialState: WorkspaceBrowserState = {
  url: '', loading: false, canGoBack: false, canGoForward: false, error: null,
};

function sanitizePreviewUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function WorkspaceBrowser({ width, obscured, sessionLabel, sessionId, baseCommitSha, initialUrl, onEvidenceSaved, onClose, onUseAgent, onUseSelection }: Props) {
  const browser = window.yoji?.workspaceBrowser;
  const viewport = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const inputId = useId();
  const [address, setAddress] = useState(initialUrl ?? '');
  const [webUrl, setWebUrl] = useState(() => (initialUrl ? sanitizePreviewUrl(initialUrl) ?? '' : ''));
  const [webFrameKey, setWebFrameKey] = useState(0);
  const [state, setState] = useState(initialState);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<BrowserReviewEvidence['outcome']>();
  const [savingEvidence, setSavingEvidence] = useState(false);
  const [opening, setOpening] = useState(false);
  const [access, setAccess] = useState<Awaited<ReturnType<WorkspaceBrowserBridge['enableAgent']>>>();
  const [changingAccess, setChangingAccess] = useState(false);
  const [clickToFixOpen, setClickToFixOpen] = useState(false);
  const [fixTargetHint, setFixTargetHint] = useState('');
  const [fixNote, setFixNote] = useState('');
  const canEnableAgent = state.url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(state.url).hostname);

  async function toggleAgent() {
    if (!browser) return;
    setError('');
    setChangingAccess(true);
    try {
      if (access) {
        await browser.disableAgent();
        setAccess(undefined);
      } else {
        setAccess(await browser.enableAgent());
      }
    } catch (reason) {
      report(reason);
    } finally {
      setChangingAccess(false);
    }
  }

  function report(reason: unknown) {
    setError(reason instanceof Error ? reason.message : String(reason));
  }

  useEffect(() => {
    if (!browser) return;
    const unsubscribe = browser.onState(setState);
    return () => {
      unsubscribe();
      void browser.close().catch(() => undefined);
    };
  }, [browser]);

  useEffect(() => {
    const element = viewport.current;
    if (!browser || !element) return;
    const update = () => {
      const { x, y, width, height } = element.getBoundingClientRect();
      void browser.layout(obscured ? null : { x, y, width, height }).catch(report);
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    observer.observe(document.documentElement);
    window.addEventListener('resize', update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [browser, obscured]);

  useEffect(() => {
    if (!initialUrl) return;
    if (!browser) {
      const safe = sanitizePreviewUrl(initialUrl);
      if (safe) {
        setAddress(safe);
        setWebUrl(safe);
      }
      return;
    }
    void browser.navigate(initialUrl).catch((error: unknown) =>
      setError(error instanceof Error ? error.message : String(error)));
  }, [browser, initialUrl]);

  useEffect(() => {
    if (state.url) setAddress(state.url);
  }, [state.url]);

  async function navigate(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!browser) {
      const safe = sanitizePreviewUrl(address);
      if (!safe) {
        setError('Enter a valid http:// or https:// preview URL.');
        return;
      }
      setAddress(safe);
      setWebUrl(safe);
      setWebFrameKey((k) => k + 1);
      return;
    }
    setOpening(true);
    try {
      await browser.navigate(address.trim());
    } catch (reason) {
      report(reason);
    } finally {
      setOpening(false);
    }
  }

  function inspectSameOriginDom() {
    setError('');
    const frame = iframeRef.current;
    if (!frame) return;
    try {
      const doc = frame.contentDocument;
      if (!doc) {
        setError('Cross-origin preview blocks direct DOM read — describe the target area manually below.');
        return;
      }
      const activeEl =
        (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null) ||
        doc.querySelector('main h1, main button, h1, button, form, [role="main"]') ||
        doc.body;
      if (!activeEl) {
        setError('No inspectable DOM element detected in the preview frame.');
        return;
      }
      const tag = activeEl.tagName.toLowerCase();
      const idPart = activeEl.id ? `#${activeEl.id}` : '';
      const clsList = typeof activeEl.className === 'string'
        ? activeEl.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).map((c) => `.${c}`).join('')
        : '';
      const win = frame.contentWindow;
      const styles = win ? win.getComputedStyle(activeEl) : null;
      const rect = activeEl.getBoundingClientRect();
      const cssSummary = styles
        ? `${Math.round(rect.width)}x${Math.round(rect.height)}px · font=${styles.fontSize} · color=${styles.color} · bg=${styles.backgroundColor}`
        : `${Math.round(rect.width)}x${Math.round(rect.height)}px`;
      const snippet = (activeEl.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      setFixTargetHint(
        `<${tag}${idPart}${clsList}>${snippet ? ` "${snippet}"` : ''} (${cssSummary})`,
      );
      setClickToFixOpen(true);
      setError(`Inspected ${tag}${idPart}${clsList} (${win?.innerWidth ?? 0}x${win?.innerHeight ?? 0} viewport).`);
    } catch {
      setError('Cross-origin preview blocks direct DOM inspection — describe the element manually below.');
    }
  }

  return (
    <aside className="ag-right vdo-browser" aria-label="Kepler Browser" style={{ width }}>
      <div className="ag-right-head vdo-browser-head">
        <h2><Globe2 size={16} /> Browser</h2>
        <button type="button" className="ag-icon-btn" onClick={onClose} aria-label="Close browser">
          <X size={15} />
        </button>
      </div>
      {browser ? (
        <>
          <form className="vdo-browser-controls" onSubmit={(event) => void navigate(event)}>
            <label htmlFor={inputId}>Page URL</label>
            <div className="vdo-browser-row">
              <input id={inputId} className="cc-input" type="url" required autoComplete="off"
                placeholder="http://localhost:3000" value={address} onChange={(event) => setAddress(event.target.value)} />
              <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm" disabled={opening || state.loading}>Open</button>
            </div>
            <div className="vdo-browser-row">
              <button type="button" className="ag-icon-btn" aria-label="Go back" disabled={!state.canGoBack}
                onClick={() => void browser.action('back').catch(report)}><ArrowLeft size={15} /></button>
              <button type="button" className="ag-icon-btn" aria-label="Go forward" disabled={!state.canGoForward}
                onClick={() => void browser.action('forward').catch(report)}><ArrowRight size={15} /></button>
              <button type="button" className="ag-icon-btn" aria-label={state.loading ? 'Stop loading' : 'Reload page'}
                disabled={!state.url && !state.loading} onClick={() => void browser.action(state.loading ? 'stop' : 'reload').catch(report)}>
                {state.loading ? <Square size={14} /> : <RotateCw size={14} />}
              </button>
            </div>
          </form>
          <div className="vdo-browser-viewport" ref={viewport}>
            {!state.url && (
              <div className="vdo-browser-empty">
                <Globe2 size={24} aria-hidden="true" />
                <h3>Open a page</h3>
                <p>Enter an HTTPS URL or start with your local development server.</p>
              </div>
            )}
          </div>
          <footer className="vdo-browser-agent">
            <div className="vdo-browser-agent-heading">
              <strong>Agent access</strong>
              <span data-enabled={!!access}>{access ? 'Enabled' : 'Off'}</span>
            </div>
            <div className="vdo-browser-row">
              <button type="button" className="ag-ghost-btn"
                disabled={!state.url || state.loading || !sessionLabel}
                onClick={() => {
                  setError('');
                  void browser.selection().then(onUseSelection).catch(report);
                }}>Attach selection</button>
              <button type="button" className="ag-ghost-btn" aria-pressed={!!access}
                disabled={changingAccess || (!access && (!canEnableAgent || state.loading))}
                onClick={() => void toggleAgent()}>{access ? 'Revoke agent access' : 'Allow local agent'}</button>
              {access && <button type="button" className="ag-ghost-btn" onClick={() => {
                const config = JSON.stringify({ command: 'node', args: [access.mcpScriptPath, access.configPath] }, null, 2);
                void navigator.clipboard.writeText(config).then(() => setError('Browser MCP configuration copied.'), report);
              }}>Copy MCP configuration</button>}
              {access && <button type="button" className="ag-ghost-btn" disabled={!sessionLabel}
                onClick={() => onUseAgent(access.configPath)}>Attach browser tools</button>}
            </div>
            {sessionId && <div>
              <label>
                Observed result
                <select className="cc-select" value={outcome ?? ''} disabled={savingEvidence}
                  onChange={(event) => {
                    const value = event.target.value;
                    setOutcome(value === 'pass' || value === 'fail' ? value : undefined);
                  }}>
                  <option value="">Record screenshot only</option>
                  <option value="pass">Passed</option>
                  <option value="fail">Failed</option>
                </select>
              </label>
              {(['before', 'after'] as const).map((phase) => (
                <button key={phase} type="button" className="ag-ghost-btn"
                  disabled={savingEvidence || !state.url || state.loading}
                  onClick={() => {
                    setSavingEvidence(true);
                    void browser.saveEvidence(sessionId, { phase, outcome, baseCommitSha }).then(() => {
                      onEvidenceSaved();
                      setError('Screenshot saved to mission Review.');
                    }).catch(report).finally(() => setSavingEvidence(false));
                  }}>
                  {phase === 'before' ? 'Save before screenshot' : 'Save after screenshot'}
                </button>
              ))}
            </div>}
            <div className="vdo-browser-status" role="status">
              {error || state.error || (state.loading ? 'Loading page…' : access
                ? 'The local agent can read and interact with this page.'
                : sessionLabel ? `Herdr session ${sessionLabel}` : 'Select a Herdr session to attach browser context.')}
            </div>
          </footer>
        </>
      ) : (
        <>
          <form className="vdo-browser-controls" onSubmit={(event) => void navigate(event)}>
            <label htmlFor={inputId}>Live Preview URL</label>
            <div className="vdo-browser-row">
              <input
                id={inputId}
                className="cc-input"
                type="text"
                autoComplete="off"
                placeholder="http://localhost:3000 or https://..."
                value={address}
                onChange={(event) => setAddress(event.target.value)}
              />
              <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm">Open</button>
              <button
                type="button"
                className="ag-icon-btn"
                aria-label="Reload preview"
                disabled={!webUrl}
                onClick={() => setWebFrameKey((k) => k + 1)}
              >
                <RotateCw size={14} />
              </button>
            </div>
          </form>
          <div className="vdo-browser-viewport kp-web-preview-viewport">
            {webUrl ? (
              <iframe
                ref={iframeRef}
                key={`${webUrl}-${webFrameKey}`}
                src={webUrl}
                title="Kepler Web Live Preview"
                className="kp-web-preview-iframe"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="vdo-browser-empty">
                <Globe2 size={24} aria-hidden="true" />
                <h3>Live Web Preview</h3>
                <p>Enter a running dev server URL (e.g. http://localhost:5173) or any embeddable HTTPS preview.</p>
                <button
                  type="button"
                  className="ag-ghost-btn"
                  style={{ marginTop: 8 }}
                  onClick={() => {
                    const target = window.location.origin;
                    setAddress(target);
                    setWebUrl(target);
                  }}
                >
                  Preview current origin
                </button>
              </div>
            )}
          </div>
          <footer className="vdo-browser-agent">
            <div className="vdo-browser-agent-heading">
              <strong>Visual Sub-Agent · Click-to-Fix</strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="ag-ghost-btn"
                  disabled={!webUrl}
                  title="Read active element tag, classes, and computed CSS on same-origin previews"
                  onClick={inspectSameOriginDom}
                >
                  Inspect DOM
                </button>
                <button
                  type="button"
                  className="ag-ghost-btn"
                  disabled={!webUrl}
                  onClick={() => setClickToFixOpen((v) => !v)}
                >
                  <Crosshair size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {clickToFixOpen ? 'Close' : 'Annotate Fix'}
                </button>
              </div>
            </div>
            {clickToFixOpen && webUrl && (
              <form
                className="kp-browser-fix-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const note = fixNote.trim();
                  if (!note) return;
                  const target = fixTargetHint.trim();
                  const summary = target
                    ? `[Click-to-Fix target: ${target}] ${note}`
                    : `[Click-to-Fix] ${note}`;
                  onUseSelection({ url: webUrl, text: summary });
                  setFixTargetHint('');
                  setFixNote('');
                  setClickToFixOpen(false);
                  setError('Sent visual fix context to active Agent Composer.');
                }}
              >
                <input
                  className="cc-input"
                  style={{ fontSize: 11.5 }}
                  placeholder="Element or area (e.g. header CTA, login card, mobile drawer)…"
                  value={fixTargetHint}
                  onChange={(e) => setFixTargetHint(e.target.value)}
                />
                <div className="vdo-browser-row">
                  <input
                    className="cc-input"
                    style={{ fontSize: 11.5 }}
                    placeholder="Describe the visual or UX fix for the agent…"
                    required
                    value={fixNote}
                    onChange={(e) => setFixNote(e.target.value)}
                    autoFocus
                  />
                  <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm">
                    <Send size={11} />
                  </button>
                </div>
              </form>
            )}
            {error && (
              <div className="vdo-browser-status" role="status">
                {error}
              </div>
            )}
          </footer>
        </>
      )}
    </aside>
  );
}
