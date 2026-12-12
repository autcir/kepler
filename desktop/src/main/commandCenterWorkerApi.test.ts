// The loopback BFF is reachable by any process on the machine that finds the ephemeral port, so the
// only gate is the per-launch credential. These cases try the paths an attacker would: no header, a
// wrong header of the same length, and the session route that mints an owner token.
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CommandCenterStore } from '../server/store';
import { createCommandCenterWorkerApi } from './commandCenterWorkerApi';
import { COMMAND_CENTER_API_PREFIX, COMMAND_CENTER_DESKTOP_HEADER } from '../shared/commandCenterDesktop';

let close: (() => Promise<void>) | undefined;
let dir: string | undefined;

afterEach(async () => {
  await close?.();
  close = undefined;
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

async function boot(credential: string) {
  dir = mkdtempSync(join(tmpdir(), 'kepler-worker-'));
  const store = new CommandCenterStore(join(dir, 'state.json'));
  const { api } = createCommandCenterWorkerApi({ store, credential });
  const server = api.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}${COMMAND_CENTER_API_PREFIX}`;
}

const session = (base: string, headers: Record<string, string> = {}) =>
  fetch(`${base}/desktop/session`, { method: 'POST', headers });

describe('the loopback BFF guards the desktop session', () => {
  it('issues an owner token to the caller that carries the credential', async () => {
    const credential = 'c'.repeat(64);
    const base = await boot(credential);
    const answer = await session(base, { [COMMAND_CENTER_DESKTOP_HEADER]: credential });
    expect(answer.status).toBe(200);
    const body = (await answer.json()) as { token?: string; user?: { role?: string } };
    expect(body.token).toMatch(/^[0-9a-f]{64}$/);
    expect(body.user?.role).toBe('owner');
  });

  it('answers 403, with no token, when the header is missing', async () => {
    const base = await boot('c'.repeat(64));
    const answer = await session(base);
    expect(answer.status).toBe(403);
    expect(await answer.text()).not.toContain('token');
  });

  it('answers 403 to a wrong credential of the same length', async () => {
    const base = await boot('c'.repeat(64));
    const answer = await session(base, { [COMMAND_CENTER_DESKTOP_HEADER]: 'c'.repeat(63) + 'd' });
    expect(answer.status).toBe(403);
  });

  it('answers 403 to a credential of a different length, without a short-circuit crash', async () => {
    const base = await boot('c'.repeat(64));
    expect((await session(base, { [COMMAND_CENTER_DESKTOP_HEADER]: 'c' })).status).toBe(403);
  });

  it('keeps every other route behind the same guard', async () => {
    const base = await boot('c'.repeat(64));
    expect((await fetch(`${base}/health`)).status).toBe(403);
    expect((await fetch(`${base}/health`, { headers: { [COMMAND_CENTER_DESKTOP_HEADER]: 'c'.repeat(64) } })).status)
      .toBe(200);
  });

  it('refuses every caller when the server was given an empty credential', async () => {
    const base = await boot('');
    expect((await session(base, { [COMMAND_CENTER_DESKTOP_HEADER]: '' })).status).toBe(403);
  });
});
