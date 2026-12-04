import { useEffect, useRef, useState, type FormEvent, type ReactElement } from 'react';
import { Play, RotateCw, Square, Terminal, Trash2, X } from 'lucide-react';
import { api, connectWebPtyStream } from '../apiClient';

export interface LiveWebTerminalProps {
  projectId?: string;
  onClose: () => void;
}

// Strip ANSI CSI escape codes cleanly for crisp browser rendering without raw HTML
function stripAnsi(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\x1b\][^\x07]*\x07/g, '');
}

export function LiveWebTerminal({ projectId, onClose }: LiveWebTerminalProps): ReactElement {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [cwdLabel, setCwdLabel] = useState('workspace');
  const [mode, setMode] = useState('connecting');
  const [output, setOutput] = useState('');
  const [command, setCommand] = useState('');
  const [status, setStatus] = useState<'starting' | 'live' | 'closed' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  async function startSession(): Promise<void> {
    cleanupRef.current?.();
    cleanupRef.current = null;
    setStatus('starting');
    setErrorMsg(null);
    try {
      const created = await api.createWebPtySession({ projectId, cols: 100, rows: 22 });
      const sid = created.session.id;
      setSessionId(sid);
      setCwdLabel(created.session.cwdLabel);
      setMode(created.session.mode);
      setOutput('');
      const unsub = connectWebPtyStream(sid, {
        onReady: (info) => {
          setCwdLabel(info.cwdLabel || created.session.cwdLabel);
          setMode(info.mode);
          setStatus('live');
        },
        onData: (chunk) => {
          setOutput((prev) => {
            const next = prev + stripAnsi(chunk);
            return next.length > 36_000 ? next.slice(-36_000) : next;
          });
        },
        onExit: (code) => {
          setOutput((prev) => `${prev}\n[process exited with code ${code}]\n`);
          setStatus('closed');
        },
        onError: (err) => {
          setErrorMsg(err);
          setStatus('error');
        },
      });
      cleanupRef.current = () => {
        unsub();
        void api.closeWebPtySession(sid).catch(() => undefined);
      };
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start live terminal session');
      setStatus('error');
    }
  }

  useEffect(() => {
    void startSession();
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (preRef.current) {
      preRef.current.scrollTop = preRef.current.scrollHeight;
    }
  }, [output]);

  async function sendLine(line: string): Promise<void> {
    if (!sessionId || status !== 'live') return;
    try {
      await api.writeWebPtyInput(sessionId, `${line}\n`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send input');
    }
  }

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    const cmd = command;
    setCommand('');
    await sendLine(cmd);
  }

  async function handleCtrlC(): Promise<void> {
    if (!sessionId || status !== 'live') return;
    try {
      await api.writeWebPtyInput(sessionId, '\x03');
    } catch {
      // Ignore
    }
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
            {status === 'live' ? mode : status}
          </span>
        </div>
        <div className="kp-ag-row-left" style={{ gap: 4 }}>
          {(['git status', 'ls -la', 'node -v'] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              className="kp-ag-cli-chip cc-mono"
              disabled={status !== 'live'}
              onClick={() => void sendLine(preset)}
            >
              {preset}
            </button>
          ))}
          <button
            type="button"
            className="kp-ag-mini-btn"
            title="Send Ctrl+C"
            disabled={status !== 'live'}
            onClick={() => void handleCtrlC()}
          >
            <Square size={10} />
          </button>
          <button
            type="button"
            className="kp-ag-mini-btn"
            title="Clear buffer"
            onClick={() => setOutput('')}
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

      <pre ref={preRef} className="kp-web-pty-out cc-mono">
        {errorMsg ? `[error] ${errorMsg}` : output || (status === 'starting' ? 'Starting workspace shell…' : '')}
      </pre>

      <form className="kp-web-pty-input-row" onSubmit={(e) => void handleSubmit(e)}>
        <span className="cc-mono kp-web-pty-prompt">$</span>
        <input
          aria-label="Terminal command input"
          className="kp-web-pty-input cc-mono"
          placeholder={status === 'live' ? 'Type a command and press Enter…' : 'Session inactive — click Restart'}
          disabled={status !== 'live'}
          value={command}
          onChange={(e) => setCommand(e.target.value)}
        />
        <button type="submit" className="kp-ag-mini-btn accent" disabled={status !== 'live'} title="Run command">
          <Play size={10} />
        </button>
      </form>
    </div>
  );
}
