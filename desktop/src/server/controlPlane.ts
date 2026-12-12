import type {
  ProjectBrainDecision,
  ProjectBrainLesson,
  ProjectBrainSearchResult,
} from '../shared/commandCenter';

/**
 * Client for the Rust control plane (`crates/control-plane`).
 *
 * The desktop is not a backend for the domains any more: it opens a local session with
 * `POST /api/v1/desktop/session` (header `x-kepler-desktop-credential`) and then calls the
 * Rust API with the returned bearer token. This module is the brain read path only.
 *
 * Neither the credential nor the token is ever written to a log or an error message.
 */

export interface ControlPlaneConfig {
  readonly url: string;
  readonly credential: string;
}

const SESSION_PATH = '/api/v1/desktop/session';
const REQUEST_TIMEOUT_MS = 5_000;

export class ControlPlaneError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ControlPlaneError';
    this.status = status;
  }
}

/**
 * Reads `KEPLER_CONTROL_PLANE_URL` and `KEPLER_DESKTOP_CREDENTIAL`.
 * Missing or empty values mean "no control plane", not a broken one: the desktop keeps its
 * current local behaviour. The values are never logged.
 */
export function controlPlaneConfig(env: NodeJS.ProcessEnv = process.env): ControlPlaneConfig | null {
  const url = env.KEPLER_CONTROL_PLANE_URL?.trim();
  const credential = env.KEPLER_DESKTOP_CREDENTIAL?.trim();
  if (!url || !credential) return null;
  return { url: url.replace(/\/+$/, ''), credential };
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ControlPlaneError('control plane request timed out');
    }
    throw new ControlPlaneError('control plane request failed');
  } finally {
    clearTimeout(timer);
  }
}

// The token lives in memory for the lifetime of the process, and is dropped on a 401.
let cachedToken: string | null = null;

/** Test seam: forget the cached token and force the next call to open a session. */
export function resetControlPlaneTokenCache(): void {
  cachedToken = null;
}

async function createDesktopSession(config: ControlPlaneConfig): Promise<string> {
  const response = await fetchWithTimeout(`${config.url}${SESSION_PATH}`, {
    method: 'POST',
    headers: { 'x-kepler-desktop-credential': config.credential },
  });
  if (!response.ok) {
    throw new ControlPlaneError(`desktop session rejected (HTTP ${response.status})`, response.status);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ControlPlaneError('desktop session returned invalid JSON');
  }
  const token = (body as { token?: unknown } | null)?.token;
  if (typeof token !== 'string' || !token) {
    throw new ControlPlaneError('desktop session returned no token');
  }
  return token;
}

/** Returns the control-plane token, or `null` when the control plane is not configured. */
export async function getDesktopToken(): Promise<string | null> {
  const config = controlPlaneConfig();
  if (!config) return null;
  if (cachedToken) return cachedToken;
  cachedToken = await createDesktopSession(config);
  return cachedToken;
}

function brainSearchUrl(config: ControlPlaneConfig, projectId: string, query: string): string {
  const base = `${config.url}/api/v1/projects/${encodeURIComponent(projectId)}/brain/search`;
  return query ? `${base}?q=${encodeURIComponent(query)}` : base;
}

function fetchProjectBrain(
  config: ControlPlaneConfig,
  projectId: string,
  query: string,
  token: string,
): Promise<Response> {
  return fetchWithTimeout(brainSearchUrl(config, projectId, query), {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function version(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function toDecision(value: Record<string, unknown>): ProjectBrainDecision {
  return {
    id: text(value.id),
    project_id: text(value.project_id),
    title: text(value.title),
    status: text(value.status),
    context: text(value.context),
    decision: text(value.decision),
    consequences: text(value.consequences),
    alternatives: text(value.alternatives),
    created_by: text(value.created_by),
    version: version(value.version),
    created_at: text(value.created_at),
    updated_at: text(value.updated_at),
  };
}

function toLesson(value: Record<string, unknown>): ProjectBrainLesson {
  return {
    id: text(value.id),
    project_id: text(value.project_id),
    statement: text(value.statement),
    evidence: text(value.evidence),
    root_cause: text(value.root_cause),
    remediation: text(value.remediation),
    regression_test: optionalText(value.regression_test),
    status: text(value.status),
    version: version(value.version),
    reviewer: optionalText(value.reviewer),
    created_at: text(value.created_at),
    updated_at: text(value.updated_at),
  };
}

/**
 * Pure parser for `BrainSearchResult` (`crates/control-plane/src/brain/models.rs:38`):
 * `{ decisions: Decision[], lessons: Lesson[] }`. Anything else is an upstream fault.
 */
export function parseBrainResponse(body: unknown): ProjectBrainSearchResult {
  if (!isRecord(body) || !Array.isArray(body.decisions) || !Array.isArray(body.lessons)) {
    throw new ControlPlaneError('brain search returned an unexpected shape');
  }
  return {
    decisions: body.decisions.filter(isRecord).map(toDecision),
    lessons: body.lessons.filter(isRecord).map(toLesson),
  };
}

/**
 * Reads the project brain from Rust. The query parameter is `q`
 * (`crates/control-plane/src/brain/models.rs:121-124`, read at `brain/api.rs:317`).
 * A 401 means the cached token expired: drop it, open one new session, retry once.
 */
export async function searchProjectBrain(
  projectId: string,
  query: string,
): Promise<ProjectBrainSearchResult> {
  const config = controlPlaneConfig();
  if (!config) {
    throw new ControlPlaneError('control plane not configured');
  }

  let token = await getDesktopToken();
  if (!token) {
    throw new ControlPlaneError('control plane not configured');
  }

  let response = await fetchProjectBrain(config, projectId, query, token);
  if (response.status === 401) {
    cachedToken = null;
    token = await getDesktopToken();
    if (!token) {
      throw new ControlPlaneError('control plane not configured');
    }
    response = await fetchProjectBrain(config, projectId, query, token);
  }

  if (!response.ok) {
    throw new ControlPlaneError(`brain search failed (HTTP ${response.status})`, response.status);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ControlPlaneError('brain search returned invalid JSON');
  }
  return parseBrainResponse(body);
}
