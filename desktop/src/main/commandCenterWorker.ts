import { randomBytes } from 'node:crypto';
import { configureWorkspaceEncryption, SessionManager } from '../server/security';
import type { AddressInfo } from 'node:net';
import { parentPort, workerData } from 'node:worker_threads';
import { createCommandCenterWorkerApi } from './commandCenterWorkerApi';
import { CommandCenterStore } from '../server/store';

const { stateFile, credential, encryptionKey, version, autoInstallSupported } = workerData as { stateFile: string; credential: string; encryptionKey?: string; version?: string; autoInstallSupported?: boolean };
if (encryptionKey) configureWorkspaceEncryption(encryptionKey);
const store = new CommandCenterStore(stateFile);
const { api, daemon } = createCommandCenterWorkerApi({
  store,
  credential,
  sessions: new SessionManager(store.sqlite),
  version,
  autoInstallSupported,
});
const server = api.listen(0, '127.0.0.1', () => {
  const { port } = server.address() as AddressInfo;
  parentPort?.postMessage({ port });
  daemon.start();
});
