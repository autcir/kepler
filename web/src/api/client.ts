import type {
  ApiError,
  AuthResponse,
  CreateTaskPayload,
  CurrentUserResponse,
  Project,
  ProjectListResponse,
  ProjectTree,
  Run,
  Task,
} from './types';

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? '';
const TOKEN_KEY = 'kepler.auth.token';
export const UNAUTHORIZED_EVENT = 'kepler:unauthorized';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

export function getToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body != null && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiRequestError(0, 'network_error', 'Cannot reach the Kepler API. Is the server running?');
  }

  if (response.status === 401) {
    setToken(null);
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const apiError = body as ApiError | null;
    throw new ApiRequestError(
      response.status,
      apiError?.code ?? 'request_failed',
      apiError?.message ?? `Request failed with status ${response.status}`,
    );
  }

  return body as T;
}

function json(body: unknown): RequestInit {
  return { method: 'POST', body: JSON.stringify(body) };
}

export const api = {
  register(email: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/api/v1/auth/register', json({ email, password }));
  },

  login(email: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/api/v1/auth/login', json({ email, password }));
  },

  logout(): Promise<void> {
    return request<void>('/api/v1/auth/logout', { method: 'POST' });
  },

  me(): Promise<CurrentUserResponse> {
    return request<CurrentUserResponse>('/api/v1/auth/me');
  },

  listProjects(): Promise<ProjectListResponse> {
    return request<ProjectListResponse>('/api/v1/projects');
  },

  createProject(name: string): Promise<Project> {
    return request<Project>('/api/v1/projects', json({ name }));
  },

  listRuns(projectId: string): Promise<Run[]> {
    const query = new URLSearchParams({ project_id: projectId });
    return request<Run[]>(`/api/v1/runs?${query.toString()}`);
  },

  createRun(projectId: string, goal: string): Promise<Run> {
    return request<Run>('/api/v1/runs', json({ project_id: projectId, goal }));
  },

  getRun(runId: string): Promise<Run> {
    return request<Run>(`/api/v1/runs/${runId}`);
  },

  projectTree(projectId: string): Promise<ProjectTree> {
    return request<ProjectTree>(`/api/v1/projects/${projectId}/tree`);
  },

  createTask(runId: string, payload: CreateTaskPayload): Promise<Task> {
    return request<Task>(`/api/v1/runs/${runId}/tasks`, json(payload));
  },
};
