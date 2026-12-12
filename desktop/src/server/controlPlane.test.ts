import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  controlPlaneConfig,
  getDesktopToken,
  parseBrainResponse,
  resetControlPlaneTokenCache,
  searchProjectBrain,
} from './controlPlane';

const BASE_URL = 'http://127.0.0.1:7717';
const CREDENTIAL = 'desktop-credential-6c1f0e';
const TOKEN = 'desktop-token-1f0e6c';
const REAUTH_TOKEN = 'desktop-token-2a7b9d';

const BRAIN_BODY = {
  decisions: [
    {
      id: '6c1f0e00-0000-4000-8000-000000000001',
      project_id: '6c1f0e00-0000-4000-8000-0000000000aa',
      title: 'A project owns one team',
      status: 'accepted',
      context: 'the desktop had no team',
      decision: 'project_teams',
      consequences: 'migration 0017',
      alternatives: 'organization team',
      created_by: 'owner',
      version: 1,
      created_at: '2026-12-12T00:00:00Z',
      updated_at: '2026-12-12T00:00:00Z',
    },
  ],
  lessons: [
    {
      id: '6c1f0e00-0000-4000-8000-000000000002',
      project_id: '6c1f0e00-0000-4000-8000-0000000000aa',
      statement: 'read the query parameter, not the assumed one',
      evidence: 'brain/api.rs',
      root_cause: 'the name was guessed',
      remediation: 'read the Rust source',
      regression_test: null,
      status: 'approved',
      version: 2,
      reviewer: null,
      created_at: '2026-12-12T00:00:00Z',
      updated_at: '2026-12-12T00:00:00Z',
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function sessionResponse(token = TOKEN): Response {
  return jsonResponse({
    user: { id: 'user-1', email: 'owner@kepler.invalid', name: 'Owner', role: 'owner', status: 'active' },
    organization: { id: 'org-1', name: 'Kepler', slug: 'kepler' },
    role: 'owner',
    token,
  });
}

function configureEnv(url: string | null = BASE_URL, credential: string | null = CREDENTIAL): void {
  vi.stubEnv('KEPLER_CONTROL_PLANE_URL', url ?? '');
  vi.stubEnv('KEPLER_DESKTOP_CREDENTIAL', credential ?? '');
}

describe('control plane client', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetControlPlaneTokenCache();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetControlPlaneTokenCache();
  });

  it('is not configured when either variable is missing, and calls nothing', async () => {
    configureEnv(null, null);
    expect(controlPlaneConfig()).toBeNull();
    expect(await getDesktopToken()).toBeNull();
    await expect(searchProjectBrain('project-1', 'team')).rejects.toThrow('control plane not configured');
    expect(fetchMock).not.toHaveBeenCalled();

    configureEnv(BASE_URL, null);
    expect(controlPlaneConfig()).toBeNull();
    configureEnv(null, CREDENTIAL);
    expect(controlPlaneConfig()).toBeNull();

    configureEnv('   ', '   ');
    expect(controlPlaneConfig()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens the session with the credential header and reads the brain with the bearer token', async () => {
    configureEnv();
    fetchMock
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(jsonResponse(BRAIN_BODY));

    const result = await searchProjectBrain('6c1f0e00-0000-4000-8000-0000000000aa', 'team version');

    expect(result.decisions).toHaveLength(1);
    expect(result.decisions[0].title).toBe('A project owns one team');
    expect(result.lessons[0].statement).toBe('read the query parameter, not the assumed one');
    expect(result.lessons[0].regression_test).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [sessionUrl, sessionInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(sessionUrl).toBe(`${BASE_URL}/api/v1/desktop/session`);
    expect(sessionInit.method).toBe('POST');
    expect(sessionInit.headers).toMatchObject({ 'x-kepler-desktop-credential': CREDENTIAL });

    const [brainUrl, brainInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(brainUrl).toBe(
      `${BASE_URL}/api/v1/projects/6c1f0e00-0000-4000-8000-0000000000aa/brain/search?q=team%20version`,
    );
    expect(brainInit.method).toBe('GET');
    expect(brainInit.headers).toMatchObject({ Authorization: `Bearer ${TOKEN}` });
    // The credential travels in a header; it must never end up in a URL.
    expect(brainUrl).not.toContain(CREDENTIAL);
    expect(sessionUrl).not.toContain(CREDENTIAL);
  });

  it('re-authenticates once and retries once on a 401', async () => {
    configureEnv();
    fetchMock
      .mockResolvedValueOnce(sessionResponse(TOKEN))
      .mockResolvedValueOnce(jsonResponse({ error: 'token expired' }, 401))
      .mockResolvedValueOnce(sessionResponse(REAUTH_TOKEN))
      .mockResolvedValueOnce(jsonResponse(BRAIN_BODY));

    const result = await searchProjectBrain('project-1', '');

    expect(result.decisions).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const authorizations = fetchMock.mock.calls.map((call) => {
      const init = call[1] as RequestInit | undefined;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      return headers.Authorization;
    });
    expect(authorizations).toEqual([
      undefined,
      `Bearer ${TOKEN}`,
      undefined,
      `Bearer ${REAUTH_TOKEN}`,
    ]);
  });

  it('does not put the credential or the token in an error message', async () => {
    configureEnv();
    fetchMock
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(jsonResponse({ error: 'boom' }, 500));

    const error = await searchProjectBrain('project-1', 'team').then(
      () => null,
      (raised: unknown) => raised as Error,
    );

    expect(error).toBeInstanceOf(Error);
    expect(error?.message).toBe('brain search failed (HTTP 500)');
    expect(error?.message).not.toContain(CREDENTIAL);
    expect(error?.message).not.toContain(TOKEN);

    // A rejected session carries the status but still no secret.
    resetControlPlaneTokenCache();
    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'invalid credential' }, 403));
    const sessionError = await getDesktopToken().then(
      () => null,
      (raised: unknown) => raised as Error,
    );
    expect(sessionError?.message).not.toContain(CREDENTIAL);
  });

  it('rejects a brain payload that is not the Rust shape', () => {
    expect(() => parseBrainResponse(null)).toThrow('unexpected shape');
    expect(() => parseBrainResponse({ decisions: [] })).toThrow('unexpected shape');
    expect(() => parseBrainResponse({ decisions: {}, lessons: [] })).toThrow('unexpected shape');
    expect(parseBrainResponse({ decisions: [], lessons: [] })).toEqual({ decisions: [], lessons: [] });
  });
});
