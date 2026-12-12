import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getProjectTeamFromControlPlane, mapTeamResponse, resetTeamProxyForTests } from './teamsProxy';

const credential = 'desktop-credential-secret-value';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function callUrl(call: unknown[]): string {
  return String(call[0]);
}

function callInit(call: unknown[]): RequestInit {
  return (call[1] ?? {}) as RequestInit;
}

beforeEach(() => {
  vi.stubEnv('KEPLER_CONTROL_PLANE_URL', '');
  vi.stubEnv('KEPLER_DESKTOP_CREDENTIAL', '');
  resetTeamProxyForTests();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetTeamProxyForTests();
});

describe('getProjectTeamFromControlPlane', () => {
  it('returns null and makes no calls when the control plane is not configured', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(getProjectTeamFromControlPlane('prj-1')).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens the session with the credential header and reads the team with the bearer token', async () => {
    vi.stubEnv('KEPLER_CONTROL_PLANE_URL', 'http://control.test');
    vi.stubEnv('KEPLER_DESKTOP_CREDENTIAL', credential);

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/desktop/session')) {
        return jsonResponse({ token: 'session-token-1' });
      }
      return jsonResponse({
        team: {
          id: 'team-1',
          project_id: 'prj-1',
          current_version: 3,
          members: [
            { agent_id: 'agent-1', role: 'worker', vertical: 'engineering', budget_limit_cents: 1250 },
          ],
        },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await getProjectTeamFromControlPlane('prj-1');
    expect(result?.status).toBe(200);

    const sessionCall = fetchMock.mock.calls.find((call) => callUrl(call).endsWith('/api/v1/desktop/session'));
    expect(sessionCall).toBeTruthy();
    expect(new Headers(callInit(sessionCall!).headers).get('x-kepler-desktop-credential')).toBe(credential);

    const teamCall = fetchMock.mock.calls.find((call) => callUrl(call).endsWith('/api/v1/projects/prj-1/team'));
    expect(teamCall).toBeTruthy();
    expect(new Headers(callInit(teamCall!).headers).get('authorization')).toBe('Bearer session-token-1');
  });

  it('re-authenticates exactly once and retries after a 401', async () => {
    vi.stubEnv('KEPLER_CONTROL_PLANE_URL', 'http://control.test');
    vi.stubEnv('KEPLER_DESKTOP_CREDENTIAL', credential);

    let sessionCalls = 0;
    let teamCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/desktop/session')) {
        sessionCalls += 1;
        return jsonResponse({ token: `session-token-${sessionCalls}` });
      }
      teamCalls += 1;
      if (teamCalls === 1) return jsonResponse({ error: 'expired' }, 401);
      return jsonResponse({ team: { id: 'team-1', project_id: 'prj-1', current_version: 2 }, members: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await getProjectTeamFromControlPlane('prj-1');
    expect(result?.status).toBe(200);
    expect(sessionCalls).toBe(2);
    expect(teamCalls).toBe(2);

    const teamRequests = fetchMock.mock.calls.filter((call) => callUrl(call).endsWith('/api/v1/projects/prj-1/team'));
    expect(new Headers(callInit(teamRequests[1]).headers).get('authorization')).toBe('Bearer session-token-2');
  });

  it('never puts the credential in an error message', async () => {
    vi.stubEnv('KEPLER_CONTROL_PLANE_URL', 'http://control.test');
    vi.stubEnv('KEPLER_DESKTOP_CREDENTIAL', credential);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error(`network failed with ${credential}`);
      }),
    );

    const result = await getProjectTeamFromControlPlane('prj-1');
    expect(result?.status).toBe(502);
    expect(JSON.stringify(result)).not.toContain(credential);
  });
});

describe('mapTeamResponse', () => {
  it('keeps the team version and maps budget cents to integers', () => {
    const mapped = mapTeamResponse({
      team: { id: 'team-1', project_id: 'prj-1', current_version: 4 },
      members: [
        { agent_id: 'agent-1', role: 'reviewer', vertical: 'security', budget_limit_cents: '1999' },
        { agent_id: 'agent-2', role: 'worker', vertical: 'engineering', budget_limit_cents: 2500.9 },
      ],
    });

    expect(mapped.team.current_version).toBe(4);
    expect(mapped.members[0].budget_limit_cents).toBe(1999);
    expect(mapped.members[1].budget_limit_cents).toBe(2500);
    expect(Number.isInteger(mapped.members[0].budget_limit_cents)).toBe(true);
    expect(mapped.members[1].role).toBe('worker');
  });
});
