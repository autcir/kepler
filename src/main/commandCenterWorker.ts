import { randomBytes } from 'node:crypto';
import { configureWorkspaceEncryption, SessionManager } from '../server/security';
import { workspaceToolsRouter } from './workspaceTools';
import type { AddressInfo } from 'node:net';
import { parentPort, workerData } from 'node:worker_threads';
import express from 'express';
import { createApiRouter } from '../server/api';
import { AutonomousGovernorDaemon } from '../server/autonomous/daemon';
import { CommandCenterStore } from '../server/store';
import { COMMAND_CENTER_API_PREFIX, COMMAND_CENTER_DESKTOP_HEADER } from '../shared/commandCenterDesktop';

const { stateFile, credential, encryptionKey, version, autoInstallSupported } = workerData as { stateFile: string; credential: string; encryptionKey?: string; version?: string; autoInstallSupported?: boolean };
if (encryptionKey) configureWorkspaceEncryption(encryptionKey);
const store = new CommandCenterStore(stateFile);
const daemon = new AutonomousGovernorDaemon(store, 'embedded_bff');
const api = express();
api.disable('x-powered-by');
api.use(COMMAND_CENTER_API_PREFIX, (request, response, next) => {
  response.setHeader('Cache-Control', 'no-store');
  if (request.headers[COMMAND_CENTER_DESKTOP_HEADER] !== credential) {
    response.sendStatus(403);
    return;
  }
  next();
});
const sessions = new SessionManager();
api.post(COMMAND_CENTER_API_PREFIX + '/desktop/session', (_request, response) => {
  const state = store.getState();
  let owner = state.users.find((user) => user.role === 'owner' && user.status === 'active');
  if (!owner && state.users.length === 0) {
    state.organization.name = 'KEPLER Workspace';
    owner = store.createUser({ email: 'local-owner@vdo.invalid', name: 'Local developer',
      password: randomBytes(32).toString('hex'), role: 'owner' });
  }
  if (!owner) {
    response.status(409).json({ error: 'This workspace has no active owner.' });
    return;
  }
  response.json({ token: sessions.create(owner.id).token, user: store.toPublicUser(owner) });
});
api.use(COMMAND_CENTER_API_PREFIX, workspaceToolsRouter(version, autoInstallSupported));
api.use(COMMAND_CENTER_API_PREFIX, createApiRouter(store, sessions, daemon));
const server = api.listen(0, '127.0.0.1', () => {
  const { port } = server.address() as AddressInfo;
  parentPort?.postMessage({ port });
  daemon.start();
});
