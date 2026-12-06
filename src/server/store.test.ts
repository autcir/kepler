import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { CommandCenterStore, WorkspaceWriteConflict } from './store';

let directory: string;
beforeEach(() => { directory = mkdtempSync(join(tmpdir(), 'vdo-store-')); });
afterEach(() => { rmSync(directory, { recursive: true, force: true }); });

it('keeps damaged workspace data for recovery', () => {
  const path = join(directory, 'workspace.json');
  writeFileSync(path, 'unreadable workspace contents');
  expect(() => new CommandCenterStore(path)).toThrow('Workspace state is unreadable');
  expect(readFileSync(path, 'utf8')).toBe('unreadable workspace contents');
});

it('rejects stale writers without overwriting the committed state', () => {
  const path = join(directory, 'workspace.json');
  const first = new CommandCenterStore(path);
  const stale = new CommandCenterStore(path);
  first.getState().organization.name = 'Saved workspace';
  first.save();
  stale.getState().organization.name = 'Stale write';
  expect(() => stale.save()).toThrow(WorkspaceWriteConflict);
  expect(new CommandCenterStore(path).getState().organization.name).toBe('Saved workspace');
});

it('starts with an empty workspace and reports unchecked connectors honestly', () => {
  const state = new CommandCenterStore(join(directory, 'workspace.json')).getState();
  expect(state.projects).toEqual([]);
  expect(state.repositories).toEqual([]);
  expect(state.herdrSessions).toEqual([]);
  expect(state.integrations.find((item) => item.id === 'github')).toMatchObject({ status: 'unverified' });
  expect(state.integrations.find((item) => item.id === 'slack')).toMatchObject({ status: 'not_implemented' });
  expect(state.capabilities.find((item) => item.id === 'cap-github-mcp')).toMatchObject({ status: 'unverified' });
});

it('omits sealed integration credentials from exported operator backups', () => {
  const store = new CommandCenterStore(join(directory, 'workspace.json'));
  store.setIntegrationSecret('eros', 'sk-live-operator-secret-1234567890');
  expect(store.getState().integrations.find((item) => item.id === 'eros')?.sealedSecret).toBeTruthy();

  const backup = store.exportBackupSnapshot();
  const integrations = backup.snapshot.integrations as Array<Record<string, unknown>>;
  expect(integrations.length).toBeGreaterThan(0);
  for (const integration of integrations) {
    expect(integration).not.toHaveProperty('sealedSecret');
  }
  const serialized = JSON.stringify(backup.snapshot);
  expect(serialized).not.toContain('sk-live-operator-secret-1234567890');
  expect(serialized).not.toContain('autcir-enc:v1:');
});

it('clears inherited connection claims that had no verification', () => {
  const path = join(directory, 'workspace.json');
  const store = new CommandCenterStore(path);
  const github = store.getState().integrations.find((item) => item.id === 'github')!;
  const capability = store.getState().capabilities.find((item) => item.id === 'cap-github-mcp')!;
  github.status = 'connected';
  capability.status = 'connected';
  capability.lastVerifiedAt = capability.updatedAt;
  store.save();
  const state = new CommandCenterStore(path).getState();
  expect(state.integrations.find((item) => item.id === 'github')?.status).toBe('unverified');
  expect(state.capabilities.find((item) => item.id === 'cap-github-mcp')).toMatchObject({ status: 'unverified' });
  expect(state.capabilities.find((item) => item.id === 'cap-github-mcp')?.lastVerifiedAt).toBeUndefined();
});
