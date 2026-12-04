import { useEffect, useRef, type ReactElement } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import type { HerdrControlKey, HerdrSession } from '../../../../shared/commandCenter';

export interface HerdrXtermSurfaceProps {
  session: HerdrSession;
  interactive: boolean;
  onSendKey?: (key: HerdrControlKey) => void;
  onSendPrompt?: (prompt: string) => void;
}

function formatLineAnsi(stream: HerdrSession['terminalBuffer'][number]['stream'], text: string): string {
  // Preserve embedded ANSI sequences from live CLI output; apply subtle color framing by stream
  if (stream === 'system') return `\x1b[36m[sys]\x1b[0m \x1b[90m${text}\x1b[0m`;
  if (stream === 'prompt') return `\x1b[1;32m❯\x1b[0m \x1b[32m${text}\x1b[0m`;
  if (stream === 'stderr') return `\x1b[31m${text}\x1b[0m`;
  return text;
}

export function HerdrXtermSurface({
  session,
  interactive,
  onSendKey,
  onSendPrompt,
}: HerdrXtermSurfaceProps): ReactElement {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const renderedCountRef = useRef<number>(0);
  const lastSessionIdRef = useRef<string>('');
  const lineBufferRef = useRef<string>('');
  const interactiveRef = useRef(interactive);
  const sendKeyRef = useRef(onSendKey);
  const sendPromptRef = useRef(onSendPrompt);

  useEffect(() => {
    interactiveRef.current = interactive;
    sendKeyRef.current = onSendKey;
    sendPromptRef.current = onSendPrompt;
  }, [interactive, onSendKey, onSendPrompt]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const terminal = new Terminal({
      scrollback: 2500,
      fontSize: 12,
      lineHeight: 1.32,
      convertEol: true,
      cursorBlink: interactiveRef.current,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      theme: {
        background: '#0b0e14',
        foreground: '#e5e9f0',
        cursor: '#7aa2f7',
        selectionBackground: 'rgba(122, 162, 247, 0.28)',
        black: '#1a1f2b',
        red: '#f7768e',
        green: '#9ece6a',
        yellow: '#e0af68',
        blue: '#7aa2f7',
        magenta: '#bb9af7',
        cyan: '#7dcfff',
        white: '#c0caf5',
      },
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(container);
    try {
      fit.fit();
    } catch {
      // Ignore initial layout measurement before visible
    }

    termRef.current = terminal;
    fitRef.current = fit;
    renderedCountRef.current = 0;
    lastSessionIdRef.current = '';

    const dataSub = terminal.onData((data) => {
      if (!interactiveRef.current) return;
      if (data === '\x03') {
        lineBufferRef.current = '';
        terminal.write('^C\r\n');
        sendKeyRef.current?.('ctrl+c');
        return;
      }
      if (data === '\x1b') {
        sendKeyRef.current?.('esc');
        return;
      }
      if (data === '\t') {
        sendKeyRef.current?.('tab');
        return;
      }
      if (data === '\r') {
        const queued = lineBufferRef.current.trim();
        lineBufferRef.current = '';
        terminal.write('\r\n');
        if (!queued) {
          sendKeyRef.current?.('enter');
        } else if (queued === 'y' || queued === 'n') {
          sendKeyRef.current?.(queued);
        } else {
          sendPromptRef.current?.(queued);
        }
        return;
      }
      if (data === '\x7f' || data === '\b') {
        if (lineBufferRef.current.length > 0) {
          lineBufferRef.current = lineBufferRef.current.slice(0, -1);
          terminal.write('\b \b');
        }
        return;
      }
      // Printable characters buffered locally until Enter so full prompts or y/n can be dispatched
      if (data >= ' ' && data !== '\x7f') {
        lineBufferRef.current += data;
        terminal.write(data);
      }
    });

    const observer = new ResizeObserver(() => {
      if (container.clientWidth > 0 && container.clientHeight > 0) {
        try {
          fit.fit();
        } catch {
          // Ignore resize race
        }
      }
    });
    observer.observe(container);

    return () => {
      dataSub.dispose();
      observer.disconnect();
      terminal.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
  }, []);

  useEffect(() => {
    const terminal = termRef.current;
    if (!terminal) return;

    if (lastSessionIdRef.current !== session.id) {
      terminal.reset();
      renderedCountRef.current = 0;
      lastSessionIdRef.current = session.id;
      lineBufferRef.current = '';
      terminal.writeln(
        `\x1b[1;34mKepler Herdr ANSI Surface\x1b[0m \x1b[90m· ${session.cliName} (${session.paneId})${session.branchName ? ` · ${session.branchName}` : ''}\x1b[0m`,
      );
    }

    const lines = session.terminalBuffer ?? [];
    if (lines.length < renderedCountRef.current) {
      terminal.reset();
      renderedCountRef.current = 0;
    }

    for (let i = renderedCountRef.current; i < lines.length; i++) {
      const entry = lines[i];
      terminal.writeln(formatLineAnsi(entry.stream, entry.text));
    }
    renderedCountRef.current = lines.length;
  }, [session.id, session.cliName, session.paneId, session.branchName, session.terminalBuffer]);

  return (
    <div
      ref={hostRef}
      className="kp-herdr-xterm"
      aria-label={`Interactive ANSI terminal for ${session.cliName} (${session.paneId})`}
      style={{
        flex: 1,
        minHeight: 140,
        width: '100%',
        background: '#0b0e14',
        padding: '4px 6px',
        overflow: 'hidden',
      }}
    />
  );
}
