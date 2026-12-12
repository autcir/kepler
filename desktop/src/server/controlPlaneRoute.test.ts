import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiRouter } from './api';
import { resetControlPlaneTokenCache } from './controlPlane';
import { CommandCenterStore } from './store';

describe('GET /api/v1/brain/project/:projectId', () => {
  let tmpDir: string;
  let store: CommandCenterStore;
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    resetControlPlaneTokenCache();
    tmpDir = mkdtempSync(join(tmpdir(), 'kepler-probe-'));
    store = new CommandCenterStore(join(tmpDir, 'state.json'));
    const app = express();
    app.use('/api/v1', createApiRouter(store));
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('bind failed');
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetControlPlaneTokenCache();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(tmpDir, { recursive: true, force: true });
  });

  async function login(): Promise<string> {
    const response = await fetch(`${baseUrl}/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'probe-owner@kepler.invalid', name: 'Probe', password: 'Local-Probe-2026!' }),
    });
    const body = (await response.json()) as { token: string };
    return body.token;
  }

  it('answers 501 without the env vars', async () => {
    const token = await login();
    const response = await fetch(`${baseUrl}/brain/project/abc`, { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status).toBe(501);
    expect(await response.json()).toEqual({ error: 'control plane not configured' });
  });

  it('proxies to the control plane and requires the brain permission', async () => {
    vi.stubEnv('KEPLER_CONTROL_PLANE_URL', 'http://127.0.0.1:7717');
    vi.stubEnv('KEPLER_DESKTOP_CREDENTIAL', 'probe-credential');
    const realFetch = globalThis.fetch;
    const controlPlaneCalls: string[] = [];
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (!url.startsWith('http://127.0.0.1:7717')) return realFetch(input, init);
      controlPlaneCalls.push(url);
      if (url.endsWith('/api/v1/desktop/session')) {
        return Promise.resolve(new Response(JSON.stringify({ token: 'probe-token' }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ decisions: [], lessons: [] }), { status: 200 }));
    });
    const token = await login();
    const response = await fetch(`${baseUrl}/brain/project/abc?q=team`, { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ decisions: [], lessons: [] });
    expect(controlPlaneCalls).toEqual([
      'http://127.0.0.1:7717/api/v1/desktop/session',
      'http://127.0.0.1:7717/api/v1/projects/abc/brain/search?q=team',
    ]);

    const anonymous = await fetch(`${baseUrl}/brain/project/abc`);
    expect(anonymous.status).toBe(401);
  });
});
