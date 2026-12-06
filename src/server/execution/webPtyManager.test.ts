import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Response } from 'express';
import { webPtyManager } from './webPtyManager';

const directories: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kepler-pty-'));
  directories.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of directories.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('webPtyManager owner isolation', () => {
  it('lists, streams, writes and closes a terminal only for its owner', () => {
    const cwd = tempDir();
    const created = webPtyManager.createSession(cwd, 80, 24, 'usr-a');
    if (!created.ok) throw new Error(created.error);
    const id = created.session.id;

    expect(webPtyManager.listSessions('usr-a').map((s) => s.id)).toContain(id);
    expect(webPtyManager.listSessions('usr-b').map((s) => s.id)).not.toContain(id);

    // A different authenticated user cannot write to, resize, stream or close it.
    expect(webPtyManager.writeInput(id, 'echo leaked\n', 'usr-b')).toBe(false);
    expect(webPtyManager.resize(id, 100, 30, 'usr-b')).toBe(false);
    expect(webPtyManager.subscribeSse(id, {} as unknown as Response, 'usr-b')).toBe(false);
    expect(webPtyManager.closeSession(id, 'usr-b')).toBe(false);

    // The owner still can, and an empty user id never grants access.
    expect(webPtyManager.writeInput(id, 'echo ok\n', 'usr-a')).toBe(true);
    expect(webPtyManager.writeInput(id, 'echo ok\n', '')).toBe(false);
    expect(webPtyManager.closeSession(id, 'usr-a')).toBe(true);
    expect(webPtyManager.listSessions('usr-a').map((s) => s.id)).not.toContain(id);
  });
});
