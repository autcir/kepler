import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, resolve } from 'node:path';
import type { Response } from 'express';
import { redactSecrets } from '../security';

interface PtyLike {
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: () => void;
  onData: (cb: (chunk: string) => void) => void;
  onExit: (cb: (ev: { exitCode: number }) => void) => void;
}

interface ManagedTerminalSession {
  id: string;
  ownerUserId: string;
  cwd: string;
  cwdLabel: string;
  mode: 'node-pty' | 'spawn-fallback';
  createdAt: string;
  lastActivityAt: number;
  buffer: string[];
  clients: Set<Response>;
  wsClients: Set<(event: 'ready' | 'data' | 'exit', payload: Record<string, unknown>) => void>;
  closed: boolean;
  exitCode?: number;
  write: (input: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: () => void;
}

const require = createRequire(import.meta.url);
const MAX_CONCURRENT_SESSIONS = 4;
const IDLE_TTL_MS = 15 * 60 * 1000;
const MAX_BUFFER_CHUNKS = 300;

function trySpawnNodePty(cwd: string, cols: number, rows: number): PtyLike | null {
  try {
    const ptyMod = require('node-pty') as {
      spawn?: (
        file: string,
        args: string[],
        options: { name: string; cols: number; rows: number; cwd: string; env: NodeJS.ProcessEnv },
      ) => PtyLike;
    };
    if (!ptyMod?.spawn) return null;
    const shell = process.platform === 'win32' ? 'powershell.exe' : (existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh');
    const args = process.platform === 'win32' ? [] : ['--norc', '--noprofile'];
    return ptyMod.spawn(shell, args, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd,
      env: {
        ...process.env,
        TERM: 'xterm-256color',
        PS1: '\\w $ ',
      },
    });
  } catch {
    return null;
  }
}

function writeSseEvent(res: Response, event: string, payload: unknown): void {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

class WebPtyManager {
  private sessions = new Map<string, ManagedTerminalSession>();

  constructor() {
    const timer = setInterval(() => this.reapIdleSessions(), 60_000);
    timer.unref?.();
  }

  createSession(
    cwdInput: string,
    cols = 100,
    rows = 24,
    ownerUserId = '',
  ): { ok: true; session: { id: string; cwdLabel: string; mode: string; createdAt: string } } | { ok: false; error: string } {
    this.reapIdleSessions();
    if (this.sessions.size >= MAX_CONCURRENT_SESSIONS) {
      // Evict oldest closed or least-recently-used session
      const oldest = [...this.sessions.values()].sort((a, b) => a.lastActivityAt - b.lastActivityAt)[0];
      if (oldest) this.terminate(oldest.id);
    }

    const cwd = resolve(cwdInput);
    if (!existsSync(cwd) || !statSync(cwd).isDirectory()) {
      return { ok: false, error: 'Workspace directory does not exist.' };
    }

    const id = `pty-${randomUUID().slice(0, 10)}`;
    const safeCols = Math.max(40, Math.min(240, Math.floor(cols || 100)));
    const safeRows = Math.max(10, Math.min(80, Math.floor(rows || 24)));
    const createdAt = new Date().toISOString();

    const ptyInst = trySpawnNodePty(cwd, safeCols, safeRows);
    let session: ManagedTerminalSession;

    const pushChunk = (raw: string) => {
      const clean = redactSecrets(raw);
      session.lastActivityAt = Date.now();
      session.buffer.push(clean);
      if (session.buffer.length > MAX_BUFFER_CHUNKS) {
        session.buffer.splice(0, session.buffer.length - MAX_BUFFER_CHUNKS);
      }
      for (const client of session.clients) {
        writeSseEvent(client, 'data', { chunk: clean });
      }
      for (const wsClient of session.wsClients) {
        wsClient('data', { chunk: clean });
      }
    };

    const markClosed = (code: number) => {
      session.closed = true;
      session.exitCode = code;
      for (const client of session.clients) {
        writeSseEvent(client, 'exit', { exitCode: code });
        if (!client.writableEnded) client.end();
      }
      for (const wsClient of session.wsClients) {
        wsClient('exit', { exitCode: code });
      }
      session.clients.clear();
      session.wsClients.clear();
    };

    if (ptyInst) {
      session = {
        id,
        ownerUserId,
        cwd,
        cwdLabel: basename(cwd) || cwd,
        mode: 'node-pty',
        createdAt,
        lastActivityAt: Date.now(),
        buffer: [],
        clients: new Set(),
        wsClients: new Set(),
        closed: false,
        write: (input: string) => {
          session.lastActivityAt = Date.now();
          ptyInst.write(input);
        },
        resize: (c: number, r: number) => {
          try {
            ptyInst.resize(Math.max(40, Math.min(240, c)), Math.max(10, Math.min(80, r)));
          } catch {
            // Ignore resize error
          }
        },
        kill: () => {
          try {
            ptyInst.kill();
          } catch {
            // Ignore kill error
          }
        },
      };
      ptyInst.onData((data) => pushChunk(data));
      ptyInst.onExit(({ exitCode }) => markClosed(exitCode));
    } else {
      const shell = existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh';
      const child: ChildProcessWithoutNullStreams = spawn(shell, ['--norc', '--noprofile'], {
        cwd,
        env: { ...process.env, TERM: 'xterm-256color' },
        stdio: 'pipe',
      });
      session = {
        id,
        ownerUserId,
        cwd,
        cwdLabel: basename(cwd) || cwd,
        mode: 'spawn-fallback',
        createdAt,
        lastActivityAt: Date.now(),
        buffer: [`Connected to live shell in ${basename(cwd)}\r\n$ `],
        clients: new Set(),
        wsClients: new Set(),
        closed: false,
        write: (input: string) => {
          session.lastActivityAt = Date.now();
          if (child.stdin.writable) {
            child.stdin.write(input);
          }
        },
        resize: () => {
          // No-op on pipe fallback
        },
        kill: () => {
          try {
            child.kill('SIGTERM');
          } catch {
            // Ignore
          }
        },
      };
      child.stdout.on('data', (buf: Buffer) => pushChunk(buf.toString('utf8')));
      child.stderr.on('data', (buf: Buffer) => pushChunk(buf.toString('utf8')));
      child.on('close', (code) => markClosed(code ?? 0));
      child.on('error', (err) => pushChunk(`\r\n[shell error: ${err.message}]\r\n`));
    }

    this.sessions.set(id, session);
    return {
      ok: true,
      session: { id: session.id, cwdLabel: session.cwdLabel, mode: session.mode, createdAt: session.createdAt },
    };
  }

  private ownedBy(sessionId: string, ownerUserId: string): ManagedTerminalSession | null {
    const s = this.sessions.get(sessionId);
    if (!s || !ownerUserId || s.ownerUserId !== ownerUserId) return null;
    return s;
  }

  writeInput(sessionId: string, data: string, ownerUserId: string): boolean {
    const s = this.ownedBy(sessionId, ownerUserId);
    if (!s || s.closed) return false;
    s.write(data.slice(0, 8192));
    return true;
  }

  resize(sessionId: string, cols: number, rows: number, ownerUserId: string): boolean {
    const s = this.ownedBy(sessionId, ownerUserId);
    if (!s || s.closed) return false;
    s.resize(cols, rows);
    return true;
  }

  subscribeSse(sessionId: string, res: Response, ownerUserId: string): boolean {
    const s = this.ownedBy(sessionId, ownerUserId);
    if (!s) return false;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    writeSseEvent(res, 'ready', {
      id: s.id,
      cwdLabel: s.cwdLabel,
      mode: s.mode,
      closed: s.closed,
    });
    if (s.buffer.length > 0) {
      writeSseEvent(res, 'data', { chunk: s.buffer.join('') });
    }
    if (s.closed) {
      writeSseEvent(res, 'exit', { exitCode: s.exitCode ?? 0 });
      res.end();
      return true;
    }

    s.clients.add(res);
    const keepAlive = setInterval(() => {
      if (!res.writableEnded) res.write(': ping\n\n');
    }, 20_000);
    res.on('close', () => {
      clearInterval(keepAlive);
      s.clients.delete(res);
    });
    return true;
  }

  subscribeWs(
    sessionId: string,
    ownerUserId: string,
    send: (event: 'ready' | 'data' | 'exit', payload: Record<string, unknown>) => void,
  ): (() => void) | null {
    const s = this.ownedBy(sessionId, ownerUserId);
    if (!s) return null;

    send('ready', {
      id: s.id,
      cwdLabel: s.cwdLabel,
      mode: s.mode,
      closed: s.closed,
    });
    if (s.buffer.length > 0) {
      send('data', { chunk: s.buffer.join('') });
    }
    if (s.closed) {
      send('exit', { exitCode: s.exitCode ?? 0 });
      return () => undefined;
    }

    s.wsClients.add(send);
    return () => {
      s.wsClients.delete(send);
    };
  }

  closeSession(sessionId: string, ownerUserId: string): boolean {
    if (!this.ownedBy(sessionId, ownerUserId)) return false;
    return this.terminate(sessionId);
  }

  private terminate(sessionId: string): boolean {
    const s = this.sessions.get(sessionId);
    if (!s) return false;
    s.kill();
    s.closed = true;
    for (const client of s.clients) {
      if (!client.writableEnded) client.end();
    }
    for (const wsClient of s.wsClients) {
      wsClient('exit', { exitCode: s.exitCode ?? 0 });
    }
    s.clients.clear();
    s.wsClients.clear();
    this.sessions.delete(sessionId);
    return true;
  }

  listSessions(ownerUserId: string): Array<{ id: string; cwdLabel: string; mode: string; createdAt: string; closed: boolean }> {
    return [...this.sessions.values()]
      .filter((s) => s.ownerUserId === ownerUserId)
      .map((s) => ({
        id: s.id,
        cwdLabel: s.cwdLabel,
        mode: s.mode,
        createdAt: s.createdAt,
        closed: s.closed,
      }));
  }

  private reapIdleSessions(): void {
    const now = Date.now();
    for (const [id, s] of this.sessions.entries()) {
      if (s.closed || now - s.lastActivityAt > IDLE_TTL_MS) {
        this.terminate(id);
      }
    }
  }
}

export const webPtyManager = new WebPtyManager();
