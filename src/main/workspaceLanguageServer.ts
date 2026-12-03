import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { basename, isAbsolute, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { WorkspaceLanguageResult } from '../shared/workspaceEditor';

const messageLimit = 4 * 1024 * 1024;
type Position = { line: number; character: number };
type Reply = { id?: number | string; method?: string; result?: unknown; error?: { message?: string }; params?: unknown };

export type WorkspaceLanguageKind = 'typescript' | 'rust';

export function createWorkspaceLanguageServer(root: string, kind: WorkspaceLanguageKind = 'typescript') {
  const binary = kind === 'rust' ? 'rust-analyzer' : 'typescript-language-server';
  const environment = { ...process.env };
  delete environment.AUTCIR_ENCRYPTION_KEY;
  delete environment.ELECTRON_RUN_AS_NODE;
  const child: ChildProcessWithoutNullStreams = spawn(binary, kind === 'rust' ? [] : ['--stdio'], {
    cwd: root, env: environment, stdio: 'pipe',
  });
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  const diagnostics = new Map<string, WorkspaceLanguageResult['diagnostics']>();
  let buffer = Buffer.alloc(0);
  let nextId = 0;
  let closed = false;
  let opened: { uri: string; version: number; text: string } | undefined;

  function close(reason = 'The language server stopped.') {
    if (closed) return;
    closed = true;
    child.kill();
    for (const { reject } of pending.values()) reject(new Error(reason));
    pending.clear();
  }

  function send(message: Record<string, unknown>) {
    if (closed) return;
    const body = JSON.stringify({ jsonrpc: '2.0', ...message });
    child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  }

  function request(method: string, params: unknown): Promise<unknown> {
    if (closed) return Promise.reject(new Error('The language server stopped.'));
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('The language server did not respond.'));
      }, 10000);
      pending.set(id, {
        resolve: (result) => { clearTimeout(timer); resolve(result); },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
      send({ id, method, params });
    });
  }

  function handle(message: Reply) {
    if (message.method && message.id !== undefined) {
      if (message.method === 'workspace/configuration') {
        const { items } = message.params as { items?: unknown[] } ?? {};
        send({ id: message.id, result: Array.isArray(items) ? items.map(() => null) : [] });
      } else {
        send({ id: message.id, error: { code: -32601, message: 'Client method unavailable' } });
      }
      return;
    }
    if (message.method === 'textDocument/publishDiagnostics') {
      const { uri, diagnostics: results } = message.params as { uri?: string; diagnostics?: unknown[] } ?? {};
      if (!uri || uri !== opened?.uri || !Array.isArray(results)) return;
      diagnostics.set(uri, results.slice(0, 60).flatMap((record) => {
        if (!record || typeof record !== 'object') return [];
        const { range, message, severity } = record as { range?: { start?: Position }; message?: unknown; severity?: number };
        const position = range?.start;
        return position && Number.isInteger(position.line) && typeof message === 'string'
          ? [{ line: position.line + 1, message: message.slice(0, 800), severity }] : [];
      }));
    }
    if (typeof message.id !== 'number') return;
    const call = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) call?.reject(new Error(message.error.message || 'The language server rejected the request.'));
    else call?.resolve(message.result);
  }

  child.stdout.on('data', (data: Buffer) => {
    try {
      buffer = Buffer.concat([buffer, data]);
      if (buffer.length > messageLimit) throw new Error('Language server output exceeded its limit.');
      while (buffer.length) {
        const separator = buffer.indexOf('\r\n\r\n');
        if (separator < 0) break;
        const length = Number(/^Content-Length:\s*(\d+)\s*$/im.exec(buffer.subarray(0, separator).toString())?.[1]);
        if (!length || length > messageLimit) throw new Error('Invalid language server message.');
        const start = separator + 4;
        if (buffer.length < start + length) break;
        handle(JSON.parse(buffer.subarray(start, start + length).toString()) as Reply);
        buffer = buffer.subarray(start + length);
      }
    } catch { close('The language server returned invalid output.'); }
  });
  child.stderr.resume();
  child.stdin.on('error', () => close());
  child.on('error', (error: NodeJS.ErrnoException) => close(error.code === 'ENOENT'
    ? `Install ${binary} on this machine to use code suggestions.` : undefined));
  child.on('exit', () => close());

  const rootUri = pathToFileURL(root).href;
  const ready = request('initialize', {
    processId: process.pid, rootUri, capabilities: {},
    ...(kind === 'rust' ? {
      initializationOptions: { cargo: { buildScripts: { enable: false } }, procMacro: { enable: false }, checkOnSave: false },
    } : {}),
    workspaceFolders: [{ uri: rootUri, name: basename(root) }],
  }).then(() => send({ method: 'initialized', params: {} })).catch((error: unknown) => {
    close();
    throw error;
  });
  async function syncDocument(path: string, text: string) {
      await ready;
      const uri = pathToFileURL(path).href;
      if (opened?.uri !== uri) {
        if (opened) send({ method: 'textDocument/didClose', params: { textDocument: { uri: opened.uri } } });
        diagnostics.clear();
        opened = { uri, text, version: 1 };
        const languageId = kind === 'rust' ? 'rust' : /\.[cm]?tsx?$/i.test(path) ? (path.endsWith('.tsx') ? 'typescriptreact' : 'typescript')
          : path.endsWith('.jsx') ? 'javascriptreact' : 'javascript';
        send({ method: 'textDocument/didOpen', params: { textDocument: { ...opened, languageId } } });
      } else if (text !== opened.text) {
        diagnostics.delete(uri);
        opened = { uri, text, version: opened.version + 1 };
        send({ method: 'textDocument/didChange', params: {
          textDocument: { uri, version: opened.version }, contentChanges: [{ text }],
        } });
      }
      return uri;
  }

  return {
    close,
    async definition(path: string, text: string, position: Position) {
      const uri = await syncDocument(path, text);
      const result = await request('textDocument/definition', { textDocument: { uri }, position });
      const items = Array.isArray(result) ? result : result ? [result] : [];
      return items.slice(0, 20).flatMap((record) => {
        if (!record || typeof record !== 'object') return [];
        const { uri, range, targetUri, targetSelectionRange } = record as {
          uri?: string; targetUri?: string; range?: { start?: Position }; targetSelectionRange?: { start?: Position };
        };
        const target = targetUri || uri;
        const line = (targetSelectionRange ?? range)?.start?.line;
        if (!target || !Number.isInteger(line) || line === undefined || line < 0) return [];
        try {
          const path = relative(root, fileURLToPath(target));
          if (!path || isAbsolute(path) || path === '..' || path.startsWith('..' + sep)) return [];
          return [{ path: path.split(sep).join('/'), line: line + 1 }];
        } catch { return []; }
      });
    },
    async complete(path: string, text: string, position: Position): Promise<WorkspaceLanguageResult> {
      const uri = await syncDocument(path, text);
      const result = await request('textDocument/completion', { textDocument: { uri }, position });
      const items: unknown = Array.isArray(result) ? result : (result as { items?: unknown } | null)?.items;
      const suggestions = Array.isArray(items) ? items.slice(0, 120).flatMap((item) =>
        item && typeof item.label === 'string' && item.label.length <= 160 && /^[\w$]+$/.test(item.label)
          ? [item.label as string] : []) : [];
      return { suggestions: [...new Set(suggestions)], diagnostics: diagnostics.get(uri) ?? [] };
    },
  };
}
