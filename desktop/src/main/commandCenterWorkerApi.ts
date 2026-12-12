import { randomBytes } from 'node:crypto';
import express, { type Express } from 'express';
import { SessionManager, timingSafeStringEqual } from '../server/security';
import { createApiRouter } from '../server/api';
import { AutonomousGovernorDaemon } from '../server/autonomous/daemon';
import type { CommandCenterStore } from '../server/store';
import { workspaceToolsRouter } from './workspaceTools';
import { COMMAND_CENTER_API_PREFIX, COMMAND_CENTER_DESKTOP_HEADER } from '../shared/commandCenterDesktop';

export interface CommandCenterWorkerApiOptions {
  store: CommandCenterStore;
  credential: string;
  sessions?: SessionManager;
  version?: string;
  autoInstallSupported?: boolean;
}

/**
 * The loopback BFF the Electron main process runs in a worker thread.
 *
 * Every route under `/api/v1` sits behind one guard, and the session route is mounted after it, so
 * `desktop/session` cannot issue an owner token to a caller that does not carry the per-launch
 * credential. The comparison is constant-time and refuses an empty credential, because a guard that
 * accepts `""` is a guard that accepts everyone.
 *
 * Kept as a factory, not built inside the worker module, so a test can boot the same app on an
 * ephemeral port and try the paths a local process would.
 */
export function createCommandCenterWorkerApi(options: CommandCenterWorkerApiOptions): {
  api: Express;
  daemon: AutonomousGovernorDaemon;
} {
  const sessions = options.sessions ?? new SessionManager(options.store.sqlite);
  const daemon = new AutonomousGovernorDaemon(options.store, 'embedded_bff');
  const credential = options.credential;

  const api = express();
  api.disable('x-powered-by');
  api.use(COMMAND_CENTER_API_PREFIX, (request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    const provided = request.headers[COMMAND_CENTER_DESKTOP_HEADER];
    if (!credential || typeof provided !== 'string' || !timingSafeStringEqual(provided, credential)) {
      response.sendStatus(403);
      return;
    }
    next();
  });
  api.post(COMMAND_CENTER_API_PREFIX + '/desktop/session', (_request, response) => {
    const state = options.store.getState();
    let owner = state.users.find((user) => user.role === 'owner' && user.status === 'active');
    if (!owner && state.users.length === 0) {
      state.organization.name = 'Kepler Workspace';
      owner = options.store.createUser({ email: 'local-owner@vdo.invalid', name: 'Local developer',
        password: randomBytes(32).toString('hex'), role: 'owner' });
    }
    if (!owner) {
      response.status(409).json({ error: 'This workspace has no active owner.' });
      return;
    }
    response.json({ token: sessions.create(owner.id).token, user: options.store.toPublicUser(owner) });
  });
  api.use(COMMAND_CENTER_API_PREFIX, workspaceToolsRouter(options.version, options.autoInstallSupported));
  api.use(COMMAND_CENTER_API_PREFIX, createApiRouter(options.store, sessions, daemon));
  return { api, daemon };
}
