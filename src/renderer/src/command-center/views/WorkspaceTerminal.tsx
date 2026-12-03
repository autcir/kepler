import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import type { WorkspaceEditorBridge } from '../../../../shared/workspaceEditor';

export function WorkspaceTerminal({ bridge }: { bridge: WorkspaceEditorBridge }) {
  const host = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const terminal = new Terminal({ scrollback: 1000, fontSize: 13, convertEol: false, cursorBlink: true });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(container);
    fit.fit();
    let closed = false;
    let shellId: string | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let observer: ResizeObserver | undefined;
    const error = (reason: unknown) => {
      if (!closed) setMessage(reason instanceof Error ? reason.message : String(reason));
    };
    void bridge.startShell(terminal.cols, terminal.rows).then((id) => {
      if (closed) { void bridge.closeShell(id).catch(() => undefined); return; }
      shellId = id;
      terminal.focus();
      const poll = async () => {
        if (closed) return;
        try {
          const update = await bridge.readShell(id);
          if (closed) return;
          if (update.output) terminal.write(update.output);
          if (update.exitCode !== undefined) setMessage(`Shell exited with code ${update.exitCode}.`);
          else timer = setTimeout(() => void poll(), 45);
        } catch (reason) { error(reason); }
      };
      terminal.onData((text) => void bridge.writeShell(id, text).catch(error));
      terminal.onResize(({ cols, rows }) => void bridge.resizeShell(id, cols, rows).catch(error));
      observer = new ResizeObserver(() => { if (container.clientWidth && container.clientHeight) fit.fit(); });
      observer.observe(container);
      void poll();
    }).catch(error);
    return () => {
      closed = true;
      clearTimeout(timer);
      observer?.disconnect();
      terminal.dispose();
      if (shellId) void bridge.closeShell(shellId).catch(() => undefined);
    };
  }, [bridge]);

  return <>
    <div className="vdo-local-terminal" ref={host} aria-label="Local shell" />
    {message && <p role="status">{message}</p>}
  </>;
}
