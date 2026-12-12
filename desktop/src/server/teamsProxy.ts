import type { TeamMember, TeamMemberRole, TeamView } from '../shared/commandCenter';

const REQUEST_TIMEOUT_MS = 5_000;
const TEAM_ROLES: readonly TeamMemberRole[] = ['coordinator', 'worker', 'reviewer', 'monitor'];

let cachedToken: string | null = null;

export function resetTeamProxyForTests(): void {
  cachedToken = null;
}

export interface TeamProxyResult {
  status: number;
  body: unknown;
}

interface ControlPlaneConfig {
  baseUrl: string;
  credential: string;
}

function controlPlaneConfig(): ControlPlaneConfig | null {
  const baseUrl = process.env.KEPLER_CONTROL_PLANE_URL?.trim();
  const credential = process.env.KEPLER_DESKTOP_CREDENTIAL?.trim();
  if (!baseUrl || !credential) return null;
  return { baseUrl: baseUrl.replace(/\/+$/, ''), credential };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function readInteger(value: unknown): number {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(numeric) ? Math.trunc(numeric) : 0;
}

function readRole(value: unknown): TeamMemberRole {
  const role = readString(value);
  return (TEAM_ROLES as readonly string[]).includes(role) ? (role as TeamMemberRole) : 'worker';
}

function readToken(payload: unknown): string {
  const root = asRecord(payload) ?? {};
  const session = asRecord(root.session) ?? {};
  return readString(root.token) || readString(root.access_token) || readString(session.token);
}

/**
 * Normalises the control-plane team payload. The roster money stays integer cents,
 * and the team version is passed through so a caller never sees a stale roster label.
 */
export function mapTeamResponse(payload: unknown): TeamView {
  const root = asRecord(payload) ?? {};
  const team = asRecord(root.team) ?? root;
  const rawMembers = Array.isArray(root.members)
    ? root.members
    : Array.isArray(team.members)
      ? team.members
      : [];

  const members: TeamMember[] = rawMembers
    .map((entry) => {
      const member = asRecord(entry) ?? {};
      return {
        agent_id: readString(member.agent_id ?? member.agentId),
        role: readRole(member.role),
        vertical: readString(member.vertical),
        budget_limit_cents: readInteger(member.budget_limit_cents ?? member.budgetLimitCents),
      };
    })
    .filter((member) => member.agent_id !== '' || member.vertical !== '' || member.role !== 'worker');

  return {
    team: {
      id: readString(team.id),
      project_id: readString(team.project_id ?? team.projectId),
      current_version: readInteger(team.current_version ?? team.currentVersion),
    },
    members,
  };
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await globalThis.fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

type SessionResult = { ok: true; token: string } | { ok: false; result: TeamProxyResult };

async function openSession(config: ControlPlaneConfig): Promise<SessionResult> {
  const response = await fetchWithTimeout(`${config.baseUrl}/api/v1/desktop/session`, {
    method: 'POST',
    headers: { 'x-kepler-desktop-credential': config.credential },
  });
  if (!response.ok) {
    return { ok: false, result: { status: 502, body: { error: 'control plane authentication failed' } } };
  }
  const token = readToken(await readJson(response));
  if (!token) {
    return { ok: false, result: { status: 502, body: { error: 'control plane authentication failed' } } };
  }
  return { ok: true, token };
}

async function readTeam(config: ControlPlaneConfig, token: string, projectId: string): Promise<Response> {
  return fetchWithTimeout(`${config.baseUrl}/api/v1/projects/${encodeURIComponent(projectId)}/team`, {
    method: 'GET',
    headers: { authorization: `Bearer ${token}` },
  });
}

/**
 * Reads one project team through the Rust control plane. Returns null when the local
 * server has no control plane configured. Error bodies are fixed labels so neither the
 * credential nor an upstream URL can leak through the desktop API.
 */
export async function getProjectTeamFromControlPlane(projectId: string): Promise<TeamProxyResult | null> {
  const config = controlPlaneConfig();
  if (!config) return null;
  if (!projectId) return { status: 400, body: { error: 'project id required' } };

  try {
    let token = cachedToken;
    if (!token) {
      const session = await openSession(config);
      if (!session.ok) return session.result;
      token = session.token;
      cachedToken = token;
    }

    let response = await readTeam(config, token, projectId);
    if (response.status === 401) {
      cachedToken = null;
      const session = await openSession(config);
      if (!session.ok) return session.result;
      token = session.token;
      cachedToken = token;
      response = await readTeam(config, token, projectId);
    }

    if (response.status === 404) {
      return { status: 404, body: (await readJson(response)) ?? { error: 'team not found' } };
    }
    if (response.status === 401) {
      cachedToken = null;
      return { status: 502, body: { error: 'control plane authentication failed' } };
    }
    if (!response.ok) {
      return { status: 502, body: { error: 'control plane error' } };
    }
    return { status: 200, body: mapTeamResponse(await readJson(response)) };
  } catch {
    return { status: 502, body: { error: 'control plane unreachable' } };
  }
}
