import { canReplaceLauncherAppImage } from './verifiedAppImageUpdate';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { app, BrowserWindow } from 'electron';
import { COMMAND_CENTER_API_PREFIX, COMMAND_CENTER_DESKTOP_HEADER } from '../shared/commandCenterDesktop';
import { ipcHandle } from './guard';
import { workspaceEncryptionKey } from './workspaceKey';

const supportedMethods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

export function registerCommandCenterApi(isMain: (window: BrowserWindow | null) => boolean): void {
  let backend: Promise<{ origin: string; credential: string }> | undefined;

  function startBackend() {
    const credential = randomBytes(32).toString('hex');
    const stateFile = process.env.AUTCIR_STATE_FILE || join(app.getPath('userData'), 'command-center.json');
    const worker = new Worker(join(__dirname, 'commandCenterWorker.js'), {
      workerData: { stateFile, credential, version: app.getVersion(), autoInstallSupported: canReplaceLauncherAppImage(), encryptionKey: workspaceEncryptionKey(stateFile) },
      env: Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== 'AUTCIR_ENCRYPTION_KEY')),
    });
    const close = () => { void worker.terminate(); };
    app.once('will-quit', close);
    return new Promise<{ origin: string; credential: string }>((resolve, reject) => {
      worker.once('message', ({ port }: { port: number }) => resolve({ origin: `http://127.0.0.1:${port}`, credential }));
      worker.once('error', reject);
      worker.once('exit', (code) => {
        app.removeListener('will-quit', close);
        backend = undefined;
        reject(new Error(`The desktop workspace backend exited (${code}).`));
      });
    });
  }

  ipcHandle('command-center:request', async ({ sender }, input: unknown) => {
    if (!isMain(BrowserWindow.fromWebContents(sender))) throw new Error('The Command Center is available in the main window.');
    if (!input || typeof input !== 'object') throw new Error('Invalid API request');
    const { path, method, authorization, body } = input as Record<string, unknown>;
    if (typeof path !== 'string' || path.length > 8192 || !path.startsWith('/') ||
        typeof method !== 'string' || !supportedMethods.has(method) ||
        (authorization !== null && (typeof authorization !== 'string' || !/^Bearer [\w.-]{1,2048}$/.test(authorization))) ||
        (body !== undefined && (typeof body !== 'string' || Buffer.byteLength(body) > 1024 * 1024 || method === 'GET'))) {
      throw new Error('Invalid API request');
    }

    backend ??= startBackend();
    const { origin, credential } = await backend;
    const target = new URL(COMMAND_CENTER_API_PREFIX + path, origin);
    if (!target.pathname.startsWith(COMMAND_CENTER_API_PREFIX + '/')) throw new Error('Invalid API route');
    const headers = new Headers({ [COMMAND_CENTER_DESKTOP_HEADER]: credential });
    if (authorization) headers.set('Authorization', authorization);
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    const response = await fetch(target, { method, headers, body, redirect: 'error' });
    return { status: response.status, text: await response.text() };
  });
}
