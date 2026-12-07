import { useEffect, useRef, useState, type ReactElement } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal as XTerm } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { RotateCw, Square, Terminal, Trash2, X } from 'lucide-react';
import { api, connectWebPtySocket } from '../apiClient';

export interface LiveWebTerminalProps {
  projectId?: string;
  onClose: () => void;
}

export function LiveWebTerminal({ projectId, onClose }: LiveWebTerminalProps): ReactElement {
  const [cwdLabel, setCwdLabel] = useState('workspace');
  const [mode, setMode] = useState('connecting');
  const [transport, setTransport] = useState<'ws' | 'sse'>('ws');
  const [status, setStatus] = useState<'starting' | 'live' | 'closed' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const connRef = useRef<{ sendInput: (d: string) => void; resize: (c: number, r: number) => void; close: () => void } | null>(null);
  const sessionRef = useRef<string | null>(null);

  function closeActiveConnection(): void {
    connRef.current?.close();
    connRef.current = null;
    if (sessionRef.current) {
      const sid = sessionRef.current;
      sessionRef.current = null;
      void api.closeWebPtySession(sid).catch(() => undefined);
    }
  }

  async function startSession(): Promise<void> {
    closeActiveConnection();
    setStatus('starting');
    setErrorMsg(null);
    const term = termRef.current;
    if (term) {
      term.clear();
      term.writeln('\x1b[90mConnecting Kepler WebSocket PTY session…\x1b[0m');
    }

    try {
      const cols = term?.cols ?? 100;
      const rows = term?.rows ?? 22;
      const created = await api.createWebPtySession({ projectId, cols, rows });
      const sid = created.session.id;
      sessionRef.current = sid;
      setCwdLabel(created.session.cwdLabel);
      setMode(created.session.mode);

      const conn = connectWebPtySocket(sid, {
        onReady: (info) => {
          setCwdLabel(info.cwdLabel || created.session.cwdLabel);
          setMode(info.mode);
          setTransport(info.transport);
          setStatus('live');
          termRef.current?.focus();
          try {
            fitRef.current?.fit();
            if (termRef.current) {
              conn.resize(termRef.current.cols, termRef.current.rows);
            }
          } catch {
            // Ignore initial fit error
          }
        },
        onData: (chunk) => {
          termRef.current?.write(chunk);
        },
        onExit: (code) => {
          termRef.current?.writeln(`\r\n\x1b[33m[process exited with code ${code}]\x1b[0m`);
          setStatus('closed');
        },
        onError: (err) => {
          setErrorMsg(err);
          setStatus('error');
        },
      });
      connRef.current = conn;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start live terminal session');
      setStatus('error');
    }
  }

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const styles = getComputedStyle(document.documentElement);
    const bg = styles.getPropertyValue('--cc-term-bg').trim() || '#14171c';
    const fg = styles.getPropertyValue('--cc-term-text').trim() || '#e4e8ef';
    const cursor = styles.getPropertyValue('--cc-accent').trim() || '#7c93f5';

    const term = new XTerm({
      scrollback: 2000,
      fontSize: 12.5,
      fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
      cursorBlink: true,
      convertEol: false,
      theme: {
        background: bg,
        foreground: fg,
        cursor,
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(container);
    try {
      fit.fit();
    } catch {
      // Ignore initial mount fit race
    }
    termRef.current = term;
    fitRef.current = fit;

    const dataDisp = term.onData((data) => {
      connRef.current?.sendInput(data);
    });
    const resizeDisp = term.onResize(({ cols, rows }) => {
      connRef.current?.resize(cols, rows);
    });
    const observer = new ResizeObserver(() => {
      if (container.clientWidth > 0 && container.clientHeight > 0) {
        try {
          fit.fit();
        } catch {
          // Ignore transient layout resize
        }
      }
    });
    observer.observe(container);

    void startSession();

    return () => {
      observer.disconnect();
      dataDisp.dispose();
      resizeDisp.dispose();
      closeActiveConnection();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  function sendPreset(cmd: string): void {
    if (status !== 'live') return;
    connRef.current?.sendInput(`${cmd}\r`);
    termRef.current?.focus();
  }

  function handleCtrlC(): void {
    if (status !== 'live') return;
    connRef.current?.sendInput('\x03');
    termRef.current?.focus();
  }

  return (
    <div className="kp-web-pty" aria-label="Interactive Web Terminal">
      <div className="kp-web-pty-head">
        <div className="kp-ag-row-left">
          <Terminal size={13} style={{ color: 'var(--cc-accent)' }} />
          <span className="cc-mono" style={{ fontSize: 12, fontWeight: 500 }}>
            Terminal · {cwdLabel}
          </span>
          <span className={`kp-status-dot ${status === 'live' ? 'ok' : status === 'error' ? 'danger' : 'warn'}`} />
          <span className="cc-mono" style={{ fontSize: 10.5, color: 'var(--cc-text-3)' }}>
            {status === 'live' ? `${mode} · ${transport.toUpperCase()}` : status}
          </span>
        </div>
        <div className="kp-ag-row-left" style={{ gap: 4 }}>
          {(['git status', 'ls -la', 'node -v'] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              className="kp-ag-cli-chip cc-mono"
              disabled={status !== 'live'}
              onClick={() => sendPreset(preset)}
            >
              {preset}
            </button>
          ))}
          <button
            type="button"
            className="kp-ag-mini-btn"
            title="Send Ctrl+C"
            disabled={status !== 'live'}
            onClick={handleCtrlC}
          >
            <Square size={10} />
          </button>
          <button
            type="button"
            className="kp-ag-mini-btn"
            title="Clear terminal"
            onClick={() => {
              termRef.current?.clear();
              termRef.current?.focus();
            }}
          >
            <Trash2 size={10} />
          </button>
          <button
            type="button"
            className="kp-ag-mini-btn"
            title="Restart terminal"
            onClick={() => void startSession()}
          >
            <RotateCw size={10} />
          </button>
          <button type="button" className="ag-icon-btn" aria-label="Close terminal" onClick={onClose}>
            <X size={13} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="kp-ag-banner error" style={{ margin: '6px 10px' }}>
          <span>{errorMsg}</span>
        </div>
      )}

      <div ref={hostRef} className="kp-web-pty-xterm" />
    </div>
  );
}
