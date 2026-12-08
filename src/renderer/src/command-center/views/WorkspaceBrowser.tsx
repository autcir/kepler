import { useEffect, useId, useRef, useState, type FormEvent, type ReactElement } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  Crosshair,
  ExternalLink,
  Globe2,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  PanelRightClose,
  RotateCw,
  ScanSearch,
  Send,
  Smartphone,
  Square,
  Tablet,
  X,
} from 'lucide-react';
import type {
  BrowserReviewEvidence,
  WorkspaceBrowserBridge,
  WorkspaceBrowserState,
} from '../../../../shared/workspaceBrowser';

interface Props {
  width: number;
  obscured: boolean;
  sessionLabel?: string;
  sessionId?: string;
  baseCommitSha?: string;
  initialUrl?: string;
  initialUrlSeq?: number;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onBackToLauncher?: () => void;
  onEvidenceSaved: () => void;
  onClose: () => void;
  onUseAgent: (configPath: string) => void;
  onUseSelection: (context: { url: string; text: string }) => void;
}

type ViewportPreset = 'desktop' | 'tablet' | 'mobile';

const initialState: WorkspaceBrowserState = {
  url: '',
  loading: false,
  canGoBack: false,
  canGoForward: false,
  error: null,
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

function isLocalhostUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(raw).hostname);
  } catch {
    return false;
  }
}

function isHttpsUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    return new URL(raw).protocol === 'https:';
  } catch {
    return false;
  }
}

export function WorkspaceBrowser({
  width: _width,
  obscured,
  sessionLabel,
  sessionId,
  baseCommitSha,
  initialUrl,
  initialUrlSeq,
  isFullscreen = false,
  onToggleFullscreen,
  onBackToLauncher,
  onEvidenceSaved,
  onClose,
  onUseAgent,
  onUseSelection,
}: Props): ReactElement {
  const browser = window.yoji?.workspaceBrowser;
  const viewport = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const inputId = useId();

  const [address, setAddress] = useState(initialUrl ?? '');
  const [webHistory, setWebHistory] = useState<string[]>(() => {
    const safe = initialUrl ? sanitizePreviewUrl(initialUrl) : null;
    return safe ? [safe] : [];
  });
  const [webHistoryIdx, setWebHistoryIdx] = useState<number>(() => (initialUrl && sanitizePreviewUrl(initialUrl) ? 0 : -1));
  const webUrl = webHistoryIdx >= 0 ? webHistory[webHistoryIdx] ?? '' : '';

  const [webFrameKey, setWebFrameKey] = useState(0);
  const [webLoading, setWebLoading] = useState(false);
  const [viewportPreset, setViewportPreset] = useState<ViewportPreset>('desktop');
  const [state, setState] = useState(initialState);
  const [statusNote, setStatusNote] = useState('');
  const [outcome, setOutcome] = useState<BrowserReviewEvidence['outcome']>();
  const [savingEvidence, setSavingEvidence] = useState(false);
  const [opening, setOpening] = useState(false);
  const [access, setAccess] = useState<Awaited<ReturnType<WorkspaceBrowserBridge['enableAgent']>>>();
  const [changingAccess, setChangingAccess] = useState(false);
  const [clickToFixOpen, setClickToFixOpen] = useState(false);
  const [fixTargetHint, setFixTargetHint] = useState('');
  const [fixNote, setFixNote] = useState('');

  const canEnableAgent = isLocalhostUrl(state.url);
  const activeUrl = browser ? state.url : webUrl;
  const isBusyLoading = browser ? opening || state.loading : webLoading;

  function report(reason: unknown) {
    setStatusNote(reason instanceof Error ? reason.message : String(reason));
  }

  function pushWebUrl(targetUrl: string) {
    const safe = sanitizePreviewUrl(targetUrl);
    if (!safe) {
      setStatusNote('Enter a valid http:// or https:// URL.');
      return;
    }
    setStatusNote('');
    setAddress(safe);
    setWebLoading(true);
    setWebHistory((prev) => {
      const sliced = webHistoryIdx >= 0 ? prev.slice(0, webHistoryIdx + 1) : [];
      if (sliced[sliced.length - 1] === safe) {
        return sliced;
      }
      const next = [...sliced, safe];
      setWebHistoryIdx(next.length - 1);
      return next;
    });
    setWebFrameKey((k) => k + 1);
  }

  async function openTargetUrl(targetUrl: string) {
    setStatusNote('');
    if (!browser) {
      pushWebUrl(targetUrl);
      return;
    }
    const safe = sanitizePreviewUrl(targetUrl);
    if (!safe) {
      setStatusNote('Enter a valid http:// or https:// URL.');
      return;
    }
    setAddress(safe);
    setOpening(true);
    try {
      await browser.navigate(safe);
    } catch (reason) {
      report(reason);
    } finally {
      setOpening(false);
    }
  }

  async function toggleAgent() {
    if (!browser) return;
    setStatusNote('');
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
  }, [browser, obscured, clickToFixOpen, isFullscreen]);

  useEffect(() => {
    if (!initialUrl) return;
    if (!browser) {
      const safe = sanitizePreviewUrl(initialUrl);
      if (safe) {
        setAddress(safe);
        setWebLoading(true);
        setWebHistory((prev) => {
          if (prev[webHistoryIdx] === safe) return prev;
          const next = [...prev.slice(0, Math.max(0, webHistoryIdx + 1)), safe];
          setWebHistoryIdx(next.length - 1);
          return next;
        });
        setWebFrameKey((k) => k + 1);
      }
      return;
    }
    const safe = sanitizePreviewUrl(initialUrl) ?? initialUrl;
    setAddress(safe);
    void browser.navigate(safe).catch((err: unknown) =>
      setStatusNote(err instanceof Error ? err.message : String(err)),
    );
  }, [browser, initialUrl, initialUrlSeq]);

  useEffect(() => {
    if (state.url) setAddress(state.url);
  }, [state.url]);

  async function handleNavigateSubmit(event: FormEvent) {
    event.preventDefault();
    await openTargetUrl(address);
  }

  function inspectSameOriginDom() {
    setStatusNote('');
    const frame = iframeRef.current;
    if (!frame) return;
    try {
      const doc = frame.contentDocument;
      if (!doc) {
        setStatusNote('Cross-origin preview blocks direct DOM read — describe the target element below.');
        setClickToFixOpen(true);
        return;
      }
      const activeEl =
        (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null) ||
        doc.querySelector('main h1, main button, h1, button, form, [role="main"]') ||
        doc.body;
      if (!activeEl) {
        setStatusNote('No inspectable DOM element detected in the preview frame.');
        return;
      }
      const tag = activeEl.tagName.toLowerCase();
      const idPart = activeEl.id ? `#${activeEl.id}` : '';
      const clsList =
        typeof activeEl.className === 'string'
          ? activeEl.className
              .trim()
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 3)
              .map((c) => `.${c}`)
              .join('')
          : '';
      const win = frame.contentWindow;
      const styles = win ? win.getComputedStyle(activeEl) : null;
      const rect = activeEl.getBoundingClientRect();
      const cssSummary = styles
        ? `${Math.round(rect.width)}x${Math.round(rect.height)}px · font=${styles.fontSize} · color=${styles.color} · bg=${styles.backgroundColor}`
        : `${Math.round(rect.width)}x${Math.round(rect.height)}px`;
      const snippet = (activeEl.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      setFixTargetHint(`<${tag}${idPart}${clsList}>${snippet ? ` "${snippet}"` : ''} (${cssSummary})`);
      setClickToFixOpen(true);
      setStatusNote(`Inspected ${tag}${idPart}${clsList} (${win?.innerWidth ?? 0}x${win?.innerHeight ?? 0}).`);
    } catch {
      setStatusNote('Cross-origin preview blocks direct DOM inspection — describe the element manually below.');
      setClickToFixOpen(true);
    }
  }

  const canWebBack = !browser && webHistoryIdx > 0;
  const canWebForward = !browser && webHistoryIdx >= 0 && webHistoryIdx < webHistory.length - 1;
  const quickPresets = [
    { label: 'Current App', url: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000' },
    { label: 'localhost:3000', url: 'http://localhost:3000' },
    { label: 'localhost:5173', url: 'http://localhost:5173' },
    { label: 'localhost:8080', url: 'http://localhost:8080' },
  ];

  return (
    <div className="kp-ag-browser" role="region" aria-label="Kepler Embedded Browser">
      {/* Antigravity Unified Browser Chrome Bar */}
      <div className="kp-ag-browser-bar">
        <div className="kp-ag-browser-nav">
          {onBackToLauncher && (
            <button
              type="button"
              className="ag-icon-btn kp-ag-browser-btn"
              onClick={onBackToLauncher}
              aria-label="Back to right panel launcher"
              title="Back to Launcher"
            >
              <ChevronLeft size={15} />
            </button>
          )}
          <button
            type="button"
            className="ag-icon-btn kp-ag-browser-btn"
            aria-label="Browser back"
            title="Back"
            disabled={browser ? !state.canGoBack : !canWebBack}
            onClick={() => {
              if (browser) {
                void browser.action('back').catch(report);
              } else if (canWebBack) {
                const nextIdx = webHistoryIdx - 1;
                setWebHistoryIdx(nextIdx);
                setAddress(webHistory[nextIdx] || '');
                setWebLoading(true);
                setWebFrameKey((k) => k + 1);
              }
            }}
          >
            <ArrowLeft size={14} />
          </button>
          <button
            type="button"
            className="ag-icon-btn kp-ag-browser-btn"
            aria-label="Browser forward"
            title="Forward"
            disabled={browser ? !state.canGoForward : !canWebForward}
            onClick={() => {
              if (browser) {
                void browser.action('forward').catch(report);
              } else if (canWebForward) {
                const nextIdx = webHistoryIdx + 1;
                setWebHistoryIdx(nextIdx);
                setAddress(webHistory[nextIdx] || '');
                setWebLoading(true);
                setWebFrameKey((k) => k + 1);
              }
            }}
          >
            <ArrowRight size={14} />
          </button>
          <button
            type="button"
            className="ag-icon-btn kp-ag-browser-btn"
            aria-label={isBusyLoading ? 'Stop loading' : 'Reload page'}
            title={isBusyLoading ? 'Stop' : 'Reload'}
            disabled={!activeUrl && !isBusyLoading}
            onClick={() => {
              if (browser) {
                void browser.action(state.loading ? 'stop' : 'reload').catch(report);
              } else if (webUrl) {
                if (webLoading) setWebLoading(false);
                else {
                  setWebLoading(true);
                  setWebFrameKey((k) => k + 1);
                }
              }
            }}
          >
            {isBusyLoading ? <Square size={12} /> : <RotateCw size={13} />}
          </button>
        </div>

        <form className="kp-ag-browser-omni" onSubmit={(e) => void handleNavigateSubmit(e)}>
          <label htmlFor={inputId} className="kp-sr-only">
            Browser URL
          </label>
          <span className="kp-ag-browser-omni-ico" aria-hidden="true">
            {isHttpsUrl(activeUrl) ? <Lock size={12} /> : <Globe2 size={13} />}
          </span>
          <input
            id={inputId}
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search or enter a URL"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          {address && (
            <button
              type="button"
              className="kp-ag-omni-clear"
              aria-label="Clear URL"
              onClick={() => setAddress('')}
            >
              <X size={12} />
            </button>
          )}
        </form>

        <div className="kp-ag-browser-tools">
          {!browser && (
            <div className="kp-ag-viewport-group" role="group" aria-label="Preview viewport size">
              <button
                type="button"
                className={`ag-icon-btn kp-ag-browser-btn ${viewportPreset === 'desktop' ? 'active' : ''}`}
                aria-label="Desktop viewport"
                aria-pressed={viewportPreset === 'desktop'}
                title="Desktop (100%)"
                onClick={() => setViewportPreset('desktop')}
              >
                <Monitor size={13} />
              </button>
              <button
                type="button"
                className={`ag-icon-btn kp-ag-browser-btn ${viewportPreset === 'tablet' ? 'active' : ''}`}
                aria-label="Tablet viewport"
                aria-pressed={viewportPreset === 'tablet'}
                title="Tablet (768px)"
                onClick={() => setViewportPreset('tablet')}
              >
                <Tablet size={13} />
              </button>
              <button
                type="button"
                className={`ag-icon-btn kp-ag-browser-btn ${viewportPreset === 'mobile' ? 'active' : ''}`}
                aria-label="Mobile viewport"
                aria-pressed={viewportPreset === 'mobile'}
                title="Mobile (390px)"
                onClick={() => setViewportPreset('mobile')}
              >
                <Smartphone size={13} />
              </button>
            </div>
          )}

          <button
            type="button"
            className={`ag-icon-btn kp-ag-browser-btn ${clickToFixOpen ? 'active' : ''}`}
            aria-label="Annotate visual fix"
            aria-pressed={clickToFixOpen}
            disabled={!activeUrl}
            title="Click-to-Fix · Send element feedback to agent"
            onClick={() => {
              if (browser && sessionLabel) {
                setStatusNote('');
                void browser.selection().then(onUseSelection).catch(report);
              } else {
                setClickToFixOpen((v) => !v);
              }
            }}
          >
            <Crosshair size={14} />
          </button>

          {activeUrl && (
            <a
              href={activeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ag-icon-btn kp-ag-browser-btn"
              aria-label="Open URL in new tab"
              title="Open externally"
            >
              <ExternalLink size={13} />
            </a>
          )}

          {onToggleFullscreen && (
            <button
              type="button"
              className="ag-icon-btn kp-ag-browser-btn"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Restore browser split size' : 'Maximize browser'}
              title={isFullscreen ? 'Restore size' : 'Maximize'}
            >
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          )}

          <button
            type="button"
            className="ag-icon-btn kp-ag-browser-btn"
            onClick={onClose}
            aria-label="Close browser"
            title="Close browser"
          >
            <PanelRightClose size={14} />
          </button>
        </div>
      </div>

      {isBusyLoading && <div className="kp-ag-browser-progress" aria-hidden="true" />}

      {/* Viewport Area */}
      {browser ? (
        <div className="vdo-browser-viewport kp-ag-browser-viewport" ref={viewport}>
          {!state.url && (
            <div className="kp-ag-browser-empty">
              <div className="kp-ag-browser-empty-ico">
                <Globe2 size={22} aria-hidden="true" />
              </div>
              <h3>Kepler Browser</h3>
              <p>Enter a URL above or launch a local target for live QA, MCP tools, and before/after visual evidence.</p>
              <div className="kp-ag-browser-presets">
                {quickPresets.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="kp-ag-preset-chip cc-mono"
                    onClick={() => void openTargetUrl(p.url)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="kp-ag-browser-stage" data-preset={viewportPreset}>
          {webUrl ? (
            <div className={`kp-ag-browser-frame-shell preset-${viewportPreset}`}>
              {viewportPreset !== 'desktop' && (
                <div className="kp-ag-frame-ruler cc-mono">
                  <span>{viewportPreset === 'mobile' ? 'Mobile · 390px' : 'Tablet · 768px'}</span>
                  <span>{new URL(webUrl).host}</span>
                </div>
              )}
              <iframe
                ref={iframeRef}
                key={`${webUrl}-${webFrameKey}`}
                src={webUrl}
                title="Kepler Embedded Live Browser"
                className="kp-ag-browser-iframe"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
                referrerPolicy="no-referrer"
                onLoad={() => setWebLoading(false)}
              />
            </div>
          ) : (
            <div className="kp-ag-browser-empty">
              <div className="kp-ag-browser-empty-ico">
                <Globe2 size={22} aria-hidden="true" />
              </div>
              <h3>Kepler Browser</h3>
              <p>Inspect any running preview server or embeddable URL with responsive breakpoints and Click-to-Fix.</p>
              <div className="kp-ag-browser-presets">
                {quickPresets.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="kp-ag-preset-chip cc-mono"
                    onClick={() => void openTargetUrl(p.url)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Compact Agent / QA Footer Strip */}
      <footer className="kp-ag-browser-footer">
        {browser ? (
          <>
            <div className="kp-ag-browser-footer-row">
              <div className="kp-ag-browser-footer-actions">
                <button
                  type="button"
                  className="kp-ag-micro-action"
                  disabled={!state.url || state.loading || !sessionLabel}
                  onClick={() => {
                    setStatusNote('');
                    void browser.selection().then(onUseSelection).catch(report);
                  }}
                >
                  <Crosshair size={12} />
                  <span>Attach selection</span>
                </button>
                <button
                  type="button"
                  className={`kp-ag-micro-action ${access ? 'active' : ''}`}
                  aria-pressed={!!access}
                  disabled={changingAccess || (!access && (!canEnableAgent || state.loading))}
                  onClick={() => void toggleAgent()}
                >
                  <span>{access ? 'Agent enabled' : 'Allow local agent'}</span>
                </button>
                {access && (
                  <>
                    <button
                      type="button"
                      className="kp-ag-micro-action"
                      onClick={() => {
                        const config = JSON.stringify(
                          { command: 'node', args: [access.mcpScriptPath, access.configPath] },
                          null,
                          2,
                        );
                        void navigator.clipboard
                          .writeText(config)
                          .then(() => setStatusNote('Browser MCP configuration copied.'), report);
                      }}
                    >
                      <span>Copy MCP</span>
                    </button>
                    <button
                      type="button"
                      className="kp-ag-micro-action"
                      disabled={!sessionLabel}
                      onClick={() => onUseAgent(access.configPath)}
                    >
                      <span>Attach tools</span>
                    </button>
                  </>
                )}
              </div>

              {sessionId && (
                <div className="kp-ag-browser-footer-actions">
                  <select
                    aria-label="Observed result"
                    className="kp-ag-mini-select"
                    value={outcome ?? ''}
                    disabled={savingEvidence}
                    onChange={(e) => {
                      const value = e.target.value;
                      setOutcome(value === 'pass' || value === 'fail' ? value : undefined);
                    }}
                  >
                    <option value="">Screenshot only</option>
                    <option value="pass">Passed</option>
                    <option value="fail">Failed</option>
                  </select>
                  {(['before', 'after'] as const).map((phase) => (
                    <button
                      key={phase}
                      type="button"
                      className="kp-ag-micro-action"
                      disabled={savingEvidence || !state.url || state.loading}
                      onClick={() => {
                        setSavingEvidence(true);
                        void browser
                          .saveEvidence(sessionId, { phase, outcome, baseCommitSha })
                          .then(() => {
                            onEvidenceSaved();
                            setStatusNote(`Saved ${phase} screenshot to Review.`);
                          })
                          .catch(report)
                          .finally(() => setSavingEvidence(false));
                      }}
                    >
                      <span>{phase === 'before' ? 'Save Before' : 'Save After'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="kp-ag-browser-status" role="status">
              {statusNote ||
                state.error ||
                (state.loading
                  ? 'Loading page…'
                  : access
                    ? 'Local browser MCP agent connected.'
                    : sessionLabel
                      ? `Linked to Herdr pane ${sessionLabel}`
                      : 'Tip: enter any localhost or HTTPS URL above.')}
            </div>
          </>
        ) : (
          <>
            <div className="kp-ag-browser-footer-row">
              <div className="kp-ag-browser-footer-actions">
                <button
                  type="button"
                  className="kp-ag-micro-action"
                  disabled={!webUrl}
                  title="Read active element tag, classes, and computed CSS on same-origin previews"
                  onClick={inspectSameOriginDom}
                >
                  <ScanSearch size={12} />
                  <span>Inspect DOM</span>
                </button>
                <button
                  type="button"
                  className={`kp-ag-micro-action ${clickToFixOpen ? 'active' : ''}`}
                  disabled={!webUrl}
                  onClick={() => setClickToFixOpen((v) => !v)}
                >
                  <Crosshair size={12} />
                  <span>{clickToFixOpen ? 'Hide Annotator' : 'Annotate Fix'}</span>
                </button>
              </div>
              <span className="kp-ag-browser-status" role="status">
                {statusNote || (webUrl ? 'Live preview ready' : 'Enter a URL or select a localhost preset')}
              </span>
            </div>

            {clickToFixOpen && webUrl && (
              <form
                className="kp-ag-browser-fix-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const note = fixNote.trim();
                  if (!note) return;
                  const target = fixTargetHint.trim();
                  const summary = target ? `[Click-to-Fix target: ${target}] ${note}` : `[Click-to-Fix] ${note}`;
                  onUseSelection({ url: webUrl, text: summary });
                  setFixTargetHint('');
                  setFixNote('');
                  setClickToFixOpen(false);
                  setStatusNote('Visual fix attached to Agent Composer.');
                }}
              >
                <input
                  className="cc-input"
                  style={{ fontSize: 12 }}
                  placeholder="Element or selector (e.g. header CTA, sidebar card)…"
                  value={fixTargetHint}
                  onChange={(e) => setFixTargetHint(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="cc-input"
                    style={{ fontSize: 12, flex: 1 }}
                    placeholder="Describe the UI or layout fix for the agent…"
                    required
                    value={fixNote}
                    onChange={(e) => setFixNote(e.target.value)}
                    autoFocus
                  />
                  <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm">
                    <Send size={12} />
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </footer>
    </div>
  );
}
